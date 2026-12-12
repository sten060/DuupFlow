// src/lib/ai-editor/analyze.ts
// 🤖 Rôle IA : voir src/lib/ai-registry.ts → ai-editor.reference, ai-editor.material, transcription (page admin /admin/ia).
//
// Base de l'Éditeur IA : transformer une vidéo de RÉFÉRENCE en « matière que
// Claude peut lire ET voir ». Un LLM ne regarde pas un .mp4 → on le pré-digère.
//
// MVP (keyframes + transcript + rythme + méta) :
//   · keyframes  → images JPEG (data URI) : Claude est multimodal, il les VOIT
//   · transcript → whisper.cpp (ce qui est dit) — dégradation douce si absent
//   · rythme     → détection de coupes FFmpeg (vitesse de montage)
//   · méta       → durée / résolution / fps / audio
//
// Réutilise les helpers éprouvés du /studio (runFFmpeg, transcribeVideo,
// sceneScores). Aucun coût LLM ici : c'est de l'extraction pure. La « recette »
// virale plus fine (vision) viendra par-dessus, plus tard.

import fs from "fs/promises";
import os from "os";
import path from "path";
import { runFFmpeg } from "@/lib/studio/pipeline";
import { sceneScores } from "@/lib/studio/analysis";
import { transcribeViaDeepgram, isDeepgramAvailable } from "./transcribe-deepgram";
import { stripGhostPhrases } from "./asr-filter";
import { REF_KEYFRAMES_MAX, REF_KEYFRAME_WIDTH, REF_KEYFRAME_QV, REF_HOOK_RATIO, REF_HOOK_MAX_SEC, SCENE_CUT_THRESHOLD } from "./analysis-config";
import { analyzeShots, analyzeColor, analyzeAudioBeats } from "./ref-profile";
import type { Shot, ColorProfile, AudioProfile } from "./ref-profile";
import { analyzeReferenceWithGemini, describeMaterial, isGeminiAvailable, geminiLastError, type CutStrip, type MaterialSegment, type MaterialMoment } from "./gemini";
import type { GeminiComprehension } from "./gemini";
import { proxyForViewing } from "./render";

export type Keyframe = { t: number; dataUri: string };

export type ReferenceAnalysis = {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  keyframes: Keyframe[];
  // words : mots horodatés (~ms, Deepgram) — MÊME pipeline que la matière
  // (get_material). Sert à mesurer la cadence de sous-titrage de la réf et à
  // croiser voix ↔ captions détectées. Absent sur les anciennes analyses.
  transcript: { phrases: { startSec: number; endSec: number; text: string }[]; fullText: string; words?: { startSec: number; endSec: number; text: string }[] } | null;
  sceneCuts: number[];
  pacing: { cutCount: number; avgCutSec: number | null };
  hookText: string | null;
  shots: Shot[];           // plans : timecodes, durée, mouvement, 2 frames
  color: ColorProfile;     // colorimétrie moyenne
  audio: AudioProfile;     // beats / bpm / énergie / type
  comprehension: GeminiComprehension | null; // couche « compréhension » (Gemini regarde la vidéo)
  notes: string[];         // messages de dégradation douce (ex. transcript indispo)
};

/* ── Probe (durée / dims / fps / audio) via ffmpeg -i (stderr) ─────────────── */
async function probe(videoPath: string): Promise<{ durationSec: number; width: number; height: number; fps: number; hasAudio: boolean }> {
  const { stderr } = await runFFmpeg(["-hide_banner", "-i", videoPath], 30_000, 64_000);
  const dur = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const durationSec = dur ? (+dur[1]) * 3600 + (+dur[2]) * 60 + parseFloat(dur[3]) : 0;
  const videoLine = stderr.split("\n").find((l) => /Stream #.*Video:/.test(l)) ?? "";
  const res = videoLine.match(/,\s*(\d{2,5})x(\d{2,5})/);
  const fpsM = videoLine.match(/(\d+(?:\.\d+)?)\s*fps/);
  const hasAudio = /Stream #.*Audio:/.test(stderr);
  // Dimensions AFFICHÉES, pas codées : un iPhone tenu verticalement enregistre
  // du 3840×2160 + une matrice de rotation de ±90°. Sans l'échange, une vidéo
  // verticale était annoncée 16:9 (format, zone sûre et cadrage faussés).
  const rot = stderr.match(/rotation of (-?\d+(?:\.\d+)?) degrees/i);
  const quarter = rot ? Math.abs(Math.round(parseFloat(rot[1]))) % 180 === 90 : false;
  const w = res ? +res[1] : 0, h = res ? +res[2] : 0;
  return {
    durationSec,
    width: quarter ? h : w,
    height: quarter ? w : h,
    fps: fpsM ? Math.round(parseFloat(fpsM[1]) * 100) / 100 : 0,
    hasAudio,
  };
}

/** Bande de 6 vignettes sur ±0,3s AUTOUR d'une coupe (une image, gauche→droite =
 *  avant→après) → base64 JPEG. Montre à Gemini la transition qu'un échantillonnage
 *  à 2 img/s ne capte pas. null si l'extraction échoue. */
async function cutStrip(videoPath: string, t: number, dir: string, i: number): Promise<CutStrip | null> {
  const out = path.join(dir, `cut_${i}.jpg`);
  const start = Math.max(0, t - 0.3);
  const { code } = await runFFmpeg(
    ["-hide_banner", "-loglevel", "error", "-ss", start.toFixed(3), "-t", "0.6", "-i", videoPath,
      "-vf", "fps=10,scale=240:-1,tile=6x1", "-frames:v", "1", "-q:v", "5", out],
    30_000,
  );
  if (code !== 0) return null;
  try {
    const b = await fs.readFile(out);
    if (!b.length) return null;
    return { t: Math.round(t * 100) / 100, b64: b.toString("base64") };
  } catch { return null; }
}

/** Durée d'un média en secondes (léger, via ffmpeg -i). 0 si indéterminée.
 *  Sert aux gardes de durée (réf/matière) AVANT toute analyse coûteuse. */
export async function probeDurationSec(mediaPath: string): Promise<number> {
  const { stderr } = await runFFmpeg(["-hide_banner", "-i", mediaPath], 30_000, 64_000);
  const d = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  return d ? (+d[1]) * 3600 + (+d[2]) * 60 + parseFloat(d[3]) : 0;
}

/* ── Une keyframe à l'instant t → JPEG data URI (largeur 480, seek rapide) ─── */
async function keyframeAt(videoPath: string, t: number, dir: string, i: number): Promise<Keyframe | null> {
  const out = path.join(dir, `kf_${i}.jpg`);
  const { code } = await runFFmpeg(
    // 480px + q:v 3 (≈ JPEG 90) : le texte fin des captions est le premier à
    // mourir en compression, et c'est précisément ce qu'on doit pouvoir lire.
    ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(3), "-i", videoPath, "-frames:v", "1", "-vf", `scale=${REF_KEYFRAME_WIDTH}:-2`, "-q:v", String(REF_KEYFRAME_QV), "-y", out],
    30_000,
  );
  if (code !== 0) return null;
  try {
    const buf = await fs.readFile(out);
    await fs.unlink(out).catch(() => {});
    if (!buf.length) return null;
    return { t: Math.round(t * 100) / 100, dataUri: `data:image/jpeg;base64,${buf.toString("base64")}` };
  } catch {
    return null;
  }
}

/* ── Choix des instants de keyframes : le MILIEU de chaque plan (état stable).
   Avant : on échantillonnait SUR les coupes — pile pendant les transitions et
   les animations d'entrée → styles illisibles et faux diagnostics (un « bug
   d'opacité » inexistant a été rapporté deux fois parce que les frames
   tombaient systématiquement en pleine animation). ── */
function pickTimestamps(durationSec: number, sceneCuts: number[], max = REF_KEYFRAMES_MAX): number[] {
  if (durationSec <= 0) return [0.1, 0.5, 1, 1.5, 2].filter((t) => t >= 0);
  const base = new Set<number>([Math.min(REF_HOOK_RATIO * durationSec, REF_HOOK_MAX_SEC)]); // le HOOK, très tôt
  if (sceneCuts.length) {
    const bounds = [0, ...sceneCuts.filter((t) => t > 0.05 && t < durationSec - 0.05).sort((a, b) => a - b), durationSec];
    for (let i = 0; i + 1 < bounds.length; i++) {
      const mid = (bounds[i] + bounds[i + 1]) / 2;
      if (mid > 0.1 && mid < durationSec - 0.1) base.add(Math.round(mid * 100) / 100);
    }
  } else {
    for (let i = 0; i < max; i++) base.add(Math.round(((i + 0.5) / max) * durationSec * 100) / 100);
  }
  return [...base].sort((a, b) => a - b).slice(0, max);
}

/**
 * Analyse une vidéo de référence → matière exploitable par Claude.
 * Ne jette jamais sur un sous-échec (transcript/scènes) : dégradation douce.
 */
export async function analyzeReferenceVideo(videoPath: string): Promise<ReferenceAnalysis> {
  const notes: string[] = [];
  const meta = await probe(videoPath);

  /* ⚠️ TOUTE LECTURE D'IMAGE passe par la version SDR, jamais par le fichier brut.
     Une vidéo iPhone est filmée en HLG (BT.2020) : lue telle quelle, elle est
     interprétée comme du BT.709 et sort délavée, blancs déviés. C'est le défaut
     que le duplicateur vidéo a réglé il y a longtemps — mais lui convertit DANS
     l'encodage, alors qu'ici l'extraction d'images shuntait le proxy.
     Conséquences (toutes réelles, mesurées sur un vrai export iPhone 4K HLG) :
       · la vignette affichée après l'upload avait de fausses couleurs ;
       · les images envoyées à Claude aussi — il analysait une référence qui ne
         ressemblait pas à ce que le moteur sait rendre ;
       · le profil colorimétrique (saturation/luminosité) était mesuré sur ces
         mêmes images, donc faux.
     Bonus : le proxy fait 1080p, donc les mesures tournent sur 4× moins de
     pixels qu'en 4K. */
  const viewPath = await proxyForViewing(videoPath).catch(() => videoPath);

  // Rythme (coupes) — best-effort. Calculé AVANT Gemini : ses timecodes servent à
  // extraire des bandes de vignettes autour de chaque coupe (détection des transitions).
  let sceneCuts: number[] = [];
  try {
    sceneCuts = (await sceneScores(viewPath, SCENE_CUT_THRESHOLD)).map((s) => Math.round(s.t * 100) / 100);
  } catch {
    notes.push("Détection de coupes indisponible (rythme approximatif).");
  }

  // Bandes de coupes pour Gemini (±0,3s, 6 vignettes) — montrent la NATURE des
  // transitions (un cut de 0,2s n'apparaît pas à 2 img/s). ~qq ffmpeg rapides.
  let cutStrips: CutStrip[] = [];
  if (isGeminiAvailable() && sceneCuts.length) {
    const sdir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_cut_"));
    try {
      const picks = sceneCuts.filter((t) => t > 0.15 && t < meta.durationSec - 0.15).slice(0, 16);
      cutStrips = (await mapLimit(picks, ANALYZE_PARALLEL, (t, i) => cutStrip(viewPath, t, sdir, i))).filter((s): s is CutStrip => !!s);
    } catch { /* best-effort */ }
    finally { await fs.rm(sdir, { recursive: true, force: true }).catch(() => {}); }
  }

  // Couche COMPRÉHENSION (Gemini regarde la vidéo + les bandes de coupes) — lancée
  // EN PARALLÈLE des mesures ci-dessous, best-effort. Sans GEMINI_API_KEY → null.
  // Plafond global (200s) : si Gemini traîne, on rend le profil SANS lui plutôt que
  // de faire échouer toute l'analyse (la route a un budget de 300s).
  // On envoie la version ALLÉGÉE (et tonemappée si HDR) : Gemini doit voir ce que
  // le moteur sait rendre, et 4K pour une lecture à 2 img/s est du transport pur.
  // Fabrication INCLUSE dans la promesse → les mesures locales démarrent quand même
  // en parallèle. Fichier déjà léger → aucun proxy, aucun surcoût.
  const comprehensionP: Promise<GeminiComprehension | null> = isGeminiAvailable()
    ? Promise.race([
        analyzeReferenceWithGemini(viewPath, cutStrips).catch(() => null),
        new Promise<null>((r) => setTimeout(() => r(null), 200_000)),
      ])
    : Promise.resolve(null);

  // Transcript — Deepgram UNIQUEMENT (choix Sten 03/12/2026 : plus de repli Groq ni whisper local).
  let transcript: ReferenceAnalysis["transcript"] = null;
  let hookText: string | null = null;
  try {
    let tr = isDeepgramAvailable() ? await transcribeViaDeepgram(videoPath) : null; // Deepgram UNIQUEMENT
    tr = stripGhostPhrases(tr); // phrases fantômes (« Sous-titrage Radio-Canada »…)
    if (tr && tr.phrases.length) {
      transcript = {
        phrases: tr.phrases.map((p) => ({ startSec: p.startSec, endSec: p.endSec, text: p.text })),
        fullText: tr.phrases.map((p) => p.text).join(" ").trim(),
        // Mots horodatés (§5) : même niveau de qualité que get_material.
        words: tr.words?.length ? tr.words.map((w) => ({ startSec: w.startSec, endSec: w.endSec, text: w.text })) : undefined,
      };
      hookText = tr.phrases[0]?.text?.trim() || null;
    } else {
      notes.push("Aucune transcription (pas de parole détectée, ou Deepgram indisponible) — analyse visuelle seule.");
    }
  } catch {
    notes.push("Transcription échouée — analyse visuelle seule.");
  }

  // Keyframes + profil structuré (plans / colorimétrie / beats) — best-effort.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_kf_"));
  let keyframes: Keyframe[] = [];
  let shots: Shot[] = [];
  let color: ColorProfile = { saturation: 0, brightness: 0, warmCold: "neutral", bw: false };
  let audio: AudioProfile = { bpm: null, beats: [], energy: [], drops: [], durationSec: 0, type: "unknown" };
  try {
    const ts = pickTimestamps(meta.durationSec, sceneCuts);
    keyframes = (await mapLimit(ts, ANALYZE_PARALLEL, (t, i) => keyframeAt(viewPath, t, dir, i))).filter((k): k is Keyframe => !!k);

    try {
      const res = await analyzeShots(viewPath, sceneCuts, meta.durationSec, dir);
      shots = res.shots;
      color = await analyzeColor(res.jpegs);
    } catch { notes.push("Analyse des plans/colorimétrie indisponible."); }

    if (meta.hasAudio) {
      try { audio = await analyzeAudioBeats(videoPath, meta.durationSec, dir, !!transcript); }
      catch { notes.push("Analyse audio (beats) indisponible."); }
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
  if (keyframes.length === 0) notes.push("Extraction des images clés impossible — vidéo illisible ?");

  const avgCutSec = sceneCuts.length > 0 && meta.durationSec > 0
    ? Math.round((meta.durationSec / (sceneCuts.length + 1)) * 100) / 100
    : null;

  // Piste classée MUSIQUE (sans voix) : le texte transcrit, s'il y en a, ce
  // sont des paroles de chanson — pas un hook parlé à reprendre.
  if (hookText && audio.type === "music") {
    hookText = null;
    notes.push("Son classé MUSIQUE : pas de hook parlé ; la transcription, si présente, correspond probablement à des paroles de chanson.");
  }

  // On récupère la compréhension (déjà en cours en parallèle).
  const comprehension = await comprehensionP;
  if (!comprehension) {
    // La CAUSE RÉELLE (quota, timeout, réponse tronquée…) était enfermée dans
    // les logs serveur : ni le user ni son Claude ne pouvaient diagnostiquer.
    // Elle remonte maintenant jusqu'à get_reference.
    const why = geminiLastError();
    notes.push(isGeminiAvailable()
      ? `Compréhension vidéo (Gemini) indisponible cette fois${why ? ` — ${why}` : ""}. Ré-uploade la référence pour réessayer.`
      : "Compréhension vidéo (Gemini) désactivée (pas de GEMINI_API_KEY) — captions/contenu des plans non lus.");
  }

  return {
    ...meta,
    keyframes,
    transcript,
    sceneCuts,
    pacing: { cutCount: sceneCuts.length, avgCutSec },
    hookText,
    shots,
    color,
    audio,
    comprehension,
    notes,
  };
}

/* ══ Analyse LÉGÈRE de la MATIÈRE (rushes/images du user) ══════════════════════
   Assez pour que Claude sache ce qu'il a sous la main (durée, dims, 1 vignette).
   Pas de transcription ici (la description du user fait le contexte) → rapide. */
export type MaterialAnalysis = {
  kind: "video" | "image" | "audio";
  durationSec?: number;
  width: number;
  height: number;
  hasAudio?: boolean;   // vidéo : a-t-elle une piste son (utile pour l'attacher)
  thumb: string | null; // 1 vignette JPEG (data URI) ; null pour l'audio
  sceneCuts?: number[]; // vidéo : timecodes de coupe (index pour découper le rush)
  transcript?: {
    phrases: { startSec: number; endSec: number; text: string }[];
    fullText: string;
    // Mots horodatés (word-level) : captions wordByWord/karaoke SYNCHRO + détection
    // des reprises. Absent sur les anciennes analyses (re-upload pour l'obtenir).
    words?: { startSec: number; endSec: number; text: string }[];
  } | null;
  audio?: AudioProfile | null; // matière SONORE (audio OU vidéo avec son) : bpm/beats/energy/drops
  // ── DÉCIDER OÙ COUPER (la réf se LIT, la matière se DÉCIDE) ──────────────
  // Sans ces champs, le monteur transposait les durées de la réf sur la matière
  // et coupait au milieu des gestes (« rien n'est cut au bon moment »).
  shots?: Shot[];              // plans mesurés + mouvement RÉELLEMENT présent
  segments?: MaterialSegment[];// ce que MONTRE chaque portion (décrit par Gemini)
  moments?: MaterialMoment[];  // instants où quelque chose change = points de coupe candidats
  voiceReliable?: boolean;     // false = transcript probablement halluciné (piste sans voix)
  notes?: string[];            // dégradations (ex. description du rush indisponible)
};

async function analyzeMaterialVideo(videoPath: string): Promise<MaterialAnalysis> {
  const meta = await probe(videoPath);
  // Transcription du rush (s'il a du son) — best-effort.
  let transcript: MaterialAnalysis["transcript"] = null;
  if (meta.hasAudio) {
    try {
      let tr = isDeepgramAvailable() ? await transcribeViaDeepgram(videoPath) : null; // Deepgram UNIQUEMENT
      tr = stripGhostPhrases(tr); // phrases fantômes (« Sous-titrage Radio-Canada »…)
      if (tr && tr.phrases.length) {
        transcript = {
          phrases: tr.phrases.map((p) => ({ startSec: p.startSec, endSec: p.endSec, text: p.text })),
          fullText: tr.phrases.map((p) => p.text).join(" ").trim(),
          // Mots horodatés (si le provider les fournit) — captions synchro + reprises.
          words: tr.words?.length ? tr.words.map((w) => ({ startSec: w.startSec, endSec: w.endSec, text: w.text })) : undefined,
        };
      }
    } catch { /* skip */ }
  }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_mkf_"));
  let thumb: string | null = null;
  let audio: AudioProfile | null = null;
  let sceneCuts: number[] = [];
  let shots: Shot[] = [];
  // Même règle que pour la référence : on ne regarde JAMAIS le fichier brut.
  // (Le son, lui, reste lu sur l'original — le proxy le recopie tel quel.)
  const viewPath = await proxyForViewing(videoPath).catch(() => videoPath);
  try {
    const t = meta.durationSec > 0 ? Math.min(0.15 * meta.durationSec, 1.5) : 0.5;
    const kf = await keyframeAt(viewPath, t, dir, 0);
    thumb = kf?.dataUri ?? null;
    // Analyse rythme/énergie/drops de la piste son du rush — pour caler coupes/effets.
    if (meta.hasAudio) {
      try { audio = await analyzeAudioBeats(videoPath, meta.durationSec, dir, !!transcript); } catch { /* skip */ }
    }
    // MÊME analyseur que la référence, branché sur la matière : coupes + plans
    // + mouvement réel. C'est ce qui manquait pour décider des points de coupe.
    try {
      sceneCuts = (await sceneScores(viewPath, SCENE_CUT_THRESHOLD)).map((x) => Math.round(x.t * 100) / 100);
    } catch { /* best-effort */ }
    try {
      shots = (await analyzeShots(viewPath, sceneCuts, meta.durationSec, dir)).shots;
    } catch { /* best-effort */ }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
  // ── Ce que MONTRE le rush + où l'on peut couper (Gemini, best-effort) ─────
  // La réf se LIT, la matière se DÉCIDE : sans description ni points de coupe,
  // le monteur transposait les durées de la réf et coupait au milieu des gestes.
  let segments: MaterialSegment[] = [];
  let moments: MaterialMoment[] = [];
  const mNotes: string[] = [];
  if (isGeminiAvailable()) {
    try {
      // Version allégée : pour la matière elle est de toute façon fabriquée à
      // l'upload (et mise en cache), donc l'envoyer ne coûte rien de plus.
      const d = await describeMaterial(await proxyForViewing(videoPath));
      if (d) { segments = d.segments; moments = d.moments; }
      else mNotes.push(`Description du rush indisponible${geminiLastError() ? ` — ${geminiLastError()}` : ""}. Les points de coupe ci-dessous ne viennent que de la MESURE d'image (changements francs) : tu n'as PAS la description de ce qui est à l'écran.`);
    } catch { mNotes.push("Description du rush indisponible (erreur interne) — points de coupe mesurés uniquement."); }
  } else {
    mNotes.push("Description du rush désactivée (pas de GEMINI_API_KEY) — points de coupe mesurés uniquement.");
  }
  // Les CHANGEMENTS D'IMAGE mesurés (ffmpeg) complètent les moments vus par
  // Gemini : sur un screencast, un changement d'écran est franc et se détecte
  // au pixel. On fusionne sans doublon (tolérance 0,35 s).
  for (const t of sceneCuts) {
    if (t < 0.2 || t > meta.durationSec - 0.2) continue;
    if (moments.some((m) => Math.abs(m.t - t) < 0.35)) continue;
    moments.push({ t, kind: "ecran", what: "changement d'image (mesuré)" });
  }
  moments.sort((a, b) => a.t - b.t);

  // VOIX FIABLE ? Whisper HALLUCINE sur une piste sans parole (« Oh, d'un de
  // nape… » sur un POV muet) et le texte était présenté comme une vraie
  // transcription. Signal simple : énergie sonore quasi nulle, ou débit de mots
  // aberrant (une vraie parole tient dans 1-5 mots/s).
  let voiceReliable: boolean | undefined;
  if (transcript) {
    const words = transcript.fullText.trim().split(/\s+/).filter(Boolean).length;
    const rate = meta.durationSec > 0 ? words / meta.durationSec : 0;
    const peak = audio?.energy?.length ? Math.max(...audio.energy.map((e) => e.level)) : 1;
    const quiet = !meta.hasAudio || peak < 0.06;
    // ⚠ « Il y a du son » ≠ « quelqu'un parle ». Le seuil d'énergie seul ratait
    // le cas le plus COURANT en short-form : rush musical sans voix. Une piste à
    // 0,15 passait le seuil, l'ASR transcrivait les paroles de la chanson, et
    // tout le nettoyage partait de là (14/08 : 81 % du hook réclamé à la coupe).
    // Deux signaux indépendants du niveau sonore viennent trancher :
    //   1. la NATURE du son, déjà classée par l'analyse audio (musique ≠ voix) ;
    //   2. la CONTRADICTION entre l'ASR et la mesure de silence — si les mots
    //      tombent majoritairement dans des plages mesurées comme silencieuses,
    //      l'un des deux ment, et c'est l'ASR (le silence, lui, se mesure).
    const isMusic = audio?.type === "music";
    const sil = audio?.silences ?? [];
    const ws = transcript.words ?? [];
    let inSilence = 0, spoken = 0;
    for (const w of ws) {
      const d = Math.max(0, w.endSec - w.startSec);
      if (!d) continue;
      spoken += d;
      for (const s of sil) inSilence += Math.max(0, Math.min(w.endSec, s.end) - Math.max(w.startSec, s.start));
    }
    const contradiction = spoken > 0 && inSilence / spoken > 0.5;
    voiceReliable = !quiet && !isMusic && !contradiction && rate >= 0.3 && rate <= 6;
    if (isMusic) mNotes.push("Piste classée MUSIQUE : le transcript est très probablement constitué de paroles de chanson, pas de parole utile.");
    if (contradiction) mNotes.push("Le transcript place des mots là où le signal est mesuré SILENCIEUX : transcription tenue pour non fiable.");
  }

  return { kind: "video", durationSec: meta.durationSec, width: meta.width, height: meta.height, hasAudio: meta.hasAudio, thumb, sceneCuts, transcript, audio, shots, segments, moments, voiceReliable, notes: mNotes };
}

async function analyzeMaterialAudio(audioPath: string): Promise<MaterialAnalysis> {
  const meta = await probe(audioPath);
  // Transcription (si voix) — best-effort ; sert aussi à typer music vs speech.
  let transcript: MaterialAnalysis["transcript"] = null;
  try {
    let tr = isDeepgramAvailable() ? await transcribeViaDeepgram(audioPath) : null; // Deepgram UNIQUEMENT
    tr = stripGhostPhrases(tr); // phrases fantômes (« Sous-titrage Radio-Canada »…)
    if (tr && tr.phrases.length) {
      transcript = {
        phrases: tr.phrases.map((p) => ({ startSec: p.startSec, endSec: p.endSec, text: p.text })),
        fullText: tr.phrases.map((p) => p.text).join(" ").trim(),
        words: tr.words?.length ? tr.words.map((w) => ({ startSec: w.startSec, endSec: w.endSec, text: w.text })) : undefined,
      };
    }
  } catch { /* skip */ }
  // Rythme / énergie / drops de la piste (bpm, beats, energy 0.25s, drops).
  let audio: AudioProfile | null = null;
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_maud_"));
  try { audio = await analyzeAudioBeats(audioPath, meta.durationSec, dir, !!transcript); }
  catch { /* skip */ }
  finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
  return { kind: "audio", durationSec: meta.durationSec, width: 0, height: 0, hasAudio: true, thumb: null, transcript, audio };
}

async function analyzeMaterialImage(imgPath: string): Promise<MaterialAnalysis> {
  try {
    const sharp = (await import("sharp")).default;
    const meta = await sharp(imgPath).metadata();
    const buf = await sharp(imgPath).resize({ width: 320, withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer();
    return { kind: "image", width: meta.width ?? 0, height: meta.height ?? 0, thumb: `data:image/jpeg;base64,${buf.toString("base64")}` };
  } catch {
    return { kind: "image", width: 0, height: 0, thumb: null };
  }
}

/** Dispatcher matière : image → sharp ; audio → probe ; sinon → vidéo (ffmpeg). */
export async function analyzeMaterial(filePath: string, mime: string): Promise<MaterialAnalysis> {
  if (mime.startsWith("image")) return analyzeMaterialImage(filePath);
  if (mime.startsWith("audio")) return analyzeMaterialAudio(filePath);
  return analyzeMaterialVideo(filePath);
}

/* Petites extractions ffmpeg (vignettes, bandes de coupes) : 3 à la fois au
   lieu de toutes d'un coup. Avant, une analyse lançait jusqu'à 28 ffmpeg
   simultanés et passait devant tout le monde dans la file du guichet
   (lib/ffmpeg-gate) — un rendu en cours attendait derrière. Même résultat,
   dans le même ordre. */
const ANALYZE_PARALLEL = 3;
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
