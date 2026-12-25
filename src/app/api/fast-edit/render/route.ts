// 🤖 Rôle IA : voir src/lib/ai-registry.ts → fast-edit.art-director, fast-edit.captions, transcription (page admin /admin/ia).
// POST /api/fast-edit/render  (JSON)
//   { uploads: [uploadId…], names, variants, varyCaption, variantAi, varyRush,
//     videoOpts: [{ aiMask, sound: { upload, mode: "mix"|"replace", volume } } | null] (par vidéo),
//     jobs: [{ video, templateId, base, values, label }] }
//   → { batchId, renders }  TOUT DE SUITE (préparation en tâche de fond)
// GET  /api/fast-edit/render?batch=<batchId> → { status, step, projectId, jobs, notes, error }
// GET  /api/fast-edit/render?ids=<jobId,…>    → état de chaque montage
// DELETE /api/fast-edit/render?batch=<batchId> → arrête une série :
//   • EN PRÉPARATION : s'arrête à la prochaine étape (quota rendu, rien compté) ;
//   • LANCÉE (« Tout arrêter ») : les montages EN FILE sont annulés, ceux EN COURS
//     vont au bout, les vidéos déjà livrées restent. Quota : seules les vidéos
//     livrées comptent (settleWhenDone). Tokens IA : la part des vidéos annulées
//     est remboursée au prorata (refundStopped).
//
// MONTAGE EN SÉRIE : chaque case cochée (vidéo × template) = un rendu par le
// MOTEUR de l'Éditeur IA (render.ts), le même que l'éditeur manuel et les
// variantes IA. Le template (JSON) est traduit en EditPlan par buildPlan() en
// résolvant ses ancrages sur la durée RÉELLE de chaque rush.
//
// Les rushes vont dans un projet CACHÉ (origin "fastedit") : jamais listé dans
// l'Éditeur IA. Pas d'analyse lourde (Gemini, rythme…) : on mesure la durée et
// le format, et on transcrit la voix SEULEMENT si un template a des sous-titres.
//
// VARIANTES : « l'IA décide, le moteur exécute » — un appel Claude (Sonnet 5.5) par
// template écrit N fiches de style (lib/fast-edit/variants*), le moteur les
// applique à toutes les vidéos ; la lisibilité est contrôlée sans IA
// (lib/fast-edit/legibility). Quota : 1 vidéo produite = 1 vidéo.

import { feT, feLang, feMsg } from "@/lib/fast-edit/server-msg";
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import crypto from "crypto";
import path from "path";
import { fastEditGate } from "@/lib/fast-edit/access";
import { createProject, addMaterial, removeMaterial } from "@/lib/ai-editor/store";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { startRenderJob, getRenderJob, cancelRenderJob, isQueued, queuePosition, runningJobsFor, waitForJob, type RenderJob } from "@/lib/ai-editor/render-jobs";
import { resolveUpload } from "@/lib/fast-edit/uploads";
import { fastEditPlanError } from "@/lib/fast-edit/quota";
import { reserveUsage, logUsageEvent, logAiEditorRender } from "@/lib/usage";
import { openJob } from "@/lib/job-journal";
import { transcribeViaDeepgram, isDeepgramAvailable } from "@/lib/ai-editor/transcribe-deepgram";
import { ffmpegBinPath } from "@/lib/studio/pipeline";
import { probeInfo, parseDuration } from "@/lib/ffmpeg-probe";
import { FAST_EDIT_TEMPLATES, FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";
import { getUsableTemplate, recordUses } from "@/lib/fast-edit/store";
import { buildPlan, type TemplateDoc, type Word } from "@/lib/fast-edit/template-doc";
import type { EditAudioTrack } from "@/lib/ai-editor/plan-types";
import { VARIANT_MAX_SEC } from "@/lib/ai-editor/render";
import { applySheet, styledElements, MAX_VARIANTS } from "@/lib/fast-edit/variants";
import { resolveSheets, type ResolvedSheets } from "@/lib/fast-edit/variant-store";
import { sampleFrames, ensureLegible, type Frames } from "@/lib/fast-edit/legibility";
import { readJsonCapped, RENDER_BODY_MAX } from "@/lib/fast-edit/body";
import { recordTransaction } from "@/lib/tokens-server";
import { VARIANTS_MODEL } from "@/lib/fast-edit/variants-ai";
import { grabFrameJpeg } from "@/lib/fast-edit/art-director";
import { randomRush, sanitizeRushOptions, type RushOptions } from "@/lib/fast-edit/rush";
import { effectivePlanForUser } from "@/lib/usage";
import { payerFor } from "@/lib/ai-editor/chat-context";
import { turnBiller, usageCents, emptyUsage, type TurnUsage } from "@/lib/ai-editor/builtin-chat";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_JOBS = 60;
/** Rendus max par lancement (montages × variantes). */
const MAX_RENDERS = FAST_EDIT_LIMITS.rendersPerLaunch;

async function gate() {
  const g = await fastEditGate();
  if (g.error) return g;
  // Plan gratuit : on explore tout, on ne produit rien (comme les autres modules).
  const planErr = await fastEditPlanError(g.user.id);
  return planErr ? { error: planErr } : g;
}
/** Texte variable : même plafond que les textes enregistrés dans un template. */
const MAX_VALUE_CHARS = 200;

type JobIn = { video: number; templateId: string; base: boolean; values: Record<string, string>; label: string };

/** Valide le manifeste envoyé par le navigateur AVANT de créer quoi que ce
 *  soit : une case mal formée ne doit jamais lancer la moitié des rendus. */
function parseJobs(raw: unknown): JobIn[] | string {
  const list = (raw as { jobs?: unknown })?.jobs;
  if (!Array.isArray(list) || !list.length) return "Aucun montage demandé.";
  if (list.length > MAX_JOBS) return `${MAX_JOBS} montages maximum par lancement (${list.length} demandés) : décoche quelques cases.`;
  const out: JobIn[] = [];
  for (const j of list as Record<string, unknown>[]) {
    const video = j?.video;
    if (typeof video !== "number" || !Number.isInteger(video) || video < 0 || video >= FAST_EDIT_LIMITS.videos) return "Manifeste invalide (vidéo).";
    if (typeof j.templateId !== "string" || !j.templateId || j.templateId.length > 80) return "Manifeste invalide (template).";
    const values: Record<string, string> = {};
    if (j.values && typeof j.values === "object") {
      for (const [k, v] of Object.entries(j.values as Record<string, unknown>)) {
        if (typeof v === "string" && k.length <= 80) values[k] = v.slice(0, MAX_VALUE_CHARS);
      }
    }
    out.push({ video, templateId: j.templateId, base: j.base === true, values, label: String(j.label ?? "").slice(0, 80) });
  }
  return out;
}

/** Son ajouté à UNE vidéo (musique, voix off…) — réglage ⚙ de la vidéo. */
type SoundIn = { upload: string; mode: "mix" | "replace"; volume: number };
/** Réglages PAR VIDÉO (engrenage de la grille « Montage en série »). */
type VideoOpt = { aiMask: boolean; sound: SoundIn | null };
function parseSound(raw: unknown): SoundIn | null {
  const o = raw as { upload?: unknown; mode?: unknown; volume?: unknown } | null;
  if (!o || typeof o.upload !== "string" || !o.upload) return null;
  const vol = Number(o.volume);
  return { upload: o.upload, mode: o.mode === "replace" ? "replace" : "mix", volume: Number.isFinite(vol) ? Math.max(0.05, Math.min(1.5, vol)) : 0.6 };
}
function parseVideoOpts(raw: unknown): (VideoOpt | null)[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, FAST_EDIT_LIMITS.videos).map((o) => {
    if (!o || typeof o !== "object") return null;
    const r = o as { aiMask?: unknown; sound?: unknown };
    const v: VideoOpt = { aiMask: r.aiMask === true, sound: parseSound(r.sound) };
    return v.aiMask || v.sound ? v : null;
  });
}

/** Durée + orientation d'un rush (rotation iPhone comprise) — sonde partagée
 *  avec retries (lib/ffmpeg-probe) : sous charge, pas de faux « illisible ». */
async function probeVideo(p: string): Promise<{ dur: number; portrait: boolean }> {
  const { stderr } = await probeInfo(p, ffmpegBinPath(), "fast-edit").catch(() => ({ stderr: "" }));
  const dur = parseDuration(stderr);
  const m = stderr.match(/Video:[^\n]*?\b(\d{2,5})x(\d{2,5})\b/);
  const w = m ? +m[1] : 1080, h = m ? +m[2] : 1920;
  const rot = /rotat(e|ion)[^\n]*?-?90/i.test(stderr);
  return { dur, portrait: rot ? w > h : h > w };
}

// ── Séries en préparation / lancées ──────────────────────────────────────
// Le lancement répond TOUT DE SUITE avec un ticket (batchId) : la préparation
// (sondes, copies, transcription, appels IA) peut prendre des minutes pour
// 20 vidéos, et un onglet fermé ou un proxy qui coupe ne doit jamais faire
// perdre une série déjà payée. Le navigateur suit le ticket (GET ?batch=),
// puis les rendus (GET ?ids=). Mémoire du process, comme les rendus eux-mêmes.
type Batch = {
  id: string; storeKey: string; createdAt: number;
  status: "preparing" | "launched" | "failed" | "cancelled";
  /** Annulation demandée par le user : la préparation s'arrête à la prochaine étape. */
  cancel?: boolean;
  step: string; projectId: string | null;
  jobs: { jobId: string | null; job: number; variant: number; error?: string }[];
  notes: string[]; error: string | null;
  /** Tokens IA débités pour les variantes (en centimes, comme le solde),
   *  remboursements déduits. */
  tokensCents: number;
  /** Répartition du débit (volume inclus / solde payé), pour rembourser au prorata. */
  chargedIncluded: number; chargedBalance: number;
  /** Payeur des tokens (le propriétaire en mode équipe) et nombre de rendus lancés. */
  payerId: string; renders: number;
  /** « Tout arrêter » déjà demandé (un seul remboursement par série). */
  stopped?: boolean;
};
const G = globalThis as unknown as { __feBatches?: Map<string, Batch>; __feLaunching?: Set<string> };
const BATCHES = (G.__feBatches ??= new Map<string, Batch>());
/** Comptes dont un lancement est EN COURS DE VALIDATION (avant que son
 *  ticket existe) : posé de façon synchrone dès l'entrée, il bloque le
 *  double clic / les deux onglets qui arrivent dans la même seconde. */
const LAUNCHING = (G.__feLaunching ??= new Set<string>());
const BATCH_TTL_MS = 12 * 3600_000;
function sweepBatches() {
  const now = Date.now();
  for (const [id, b] of BATCHES) if (now - b.createdAt > BATCH_TTL_MS) BATCHES.delete(id);
}
const preparingFor = (storeKey: string) => [...BATCHES.values()].some((b) => b.storeKey === storeKey && b.status === "preparing");

export async function POST(req: NextRequest) {
  const g = await gate();
  if ("error" in g) return g.error;
  const user = g.user!;
  const { storeKey } = await editorScopeForUser(user.id, req);
  sweepBatches();

  // Un seul lancement à la fois par compte (série en préparation OU rendus en
  // cours) : sinon un double clic lance deux séries, et une série monopolise
  // la file de rendu partagée (Éditeur IA, MCP…) de tout le monde.
  if (LAUNCHING.has(storeKey) || preparingFor(storeKey) || runningJobsFor(storeKey).length) {
    return NextResponse.json({ error: await feT("Une série est déjà en cours de montage : attends qu'elle se termine.") }, { status: 429 });
  }
  LAUNCHING.add(storeKey);
  try {
    return await launchBatch(req, user.id, storeKey);
  } finally {
    LAUNCHING.delete(storeKey);
  }
}

async function launchBatch(req: NextRequest, userId: string, storeKey: string): Promise<NextResponse> {
  const user = { id: userId };
  // Tokens IA des variantes : même enveloppe que le Claude intégré et la
  // Duplication IA (offert du mois, puis solde), payée par le PROPRIÉTAIRE.
  const scope = await editorScopeForUser(userId, req);
  const [plan, payerId] = await Promise.all([effectivePlanForUser(userId), payerFor(userId, scope.ctx.ownerId)]);
  // Corps = JSON léger (les rushes sont DÉJÀ sur disque via /api/fast-edit/upload).
  const body = await readJsonCapped(req, RENDER_BODY_MAX);
  if (body === "too_big") return NextResponse.json({ error: await feT("Demande trop lourde : lance moins de montages à la fois.") }, { status: 413 });
  const raw = body as { jobs?: unknown; uploads?: unknown } | null;
  if (!raw) return NextResponse.json({ error: await feT("Envoi illisible.") }, { status: 400 });
  const parsed = parseJobs(raw);
  if (typeof parsed === "string") return NextResponse.json({ error: parsed }, { status: 400 });
  const jobs = parsed;
  // Variantes VISUELLES (fiches IA) : n°1 = le template tel quel.
  const nVariants = Math.max(1, Math.min(MAX_VARIANTS, Math.floor(Number((raw as { variants?: unknown }).variants) || 1)));
  const varyCaption = (raw as { varyCaption?: unknown }).varyCaption === true;
  // Variantes IA (directeur artistique, tokens) ou classiques (règles, gratuit).
  const variantAi = (raw as { variantAi?: unknown }).variantAi !== false;
  // « Varier aussi la vidéo » : zoom/recadrage, coupe, volume, luminosité au hasard.
  const varyRush = (raw as { varyRush?: unknown }).varyRush === true;
  const rushOpts = sanitizeRushOptions((raw as { rushOpts?: unknown }).rushOpts);
  const videoOpts = parseVideoOpts((raw as { videoOpts?: unknown }).videoOpts);
  if (jobs.length * nVariants > MAX_RENDERS) {
    return NextResponse.json({ error: await feT(`${MAX_RENDERS} vidéos maximum par lancement (${jobs.length} montages × ${nVariants} variantes = ${jobs.length * nVariants}) : baisse les variantes ou décoche des cases.`) }, { status: 400 });
  }

  // ── Templates (styles DuupFlow ou templates perso / publics) ──
  const docs = new Map<string, TemplateDoc>();
  for (const j of jobs) {
    if (docs.has(j.templateId)) continue;
    const doc = j.base ? FAST_EDIT_TEMPLATES.find((x) => x.id === j.templateId)?.doc : (await getUsableTemplate(user.id, j.templateId))?.overlay;
    if (!doc) return NextResponse.json({ error: await feT(`Template introuvable (${j.templateId}).`) }, { status: 404 });
    docs.set(j.templateId, doc);
  }
  // Les variantes changent le STYLE DES TEXTES : un template sans texte (images
  // seules) donnerait N copies identiques — 1 seule version, 1 seule facturée.
  const variantsOf = new Map([...docs].map(([id, d]) => [id, styledElements(d).length ? nVariants : 1]));
  const nRenders = jobs.reduce((n, j) => n + variantsOf.get(j.templateId)!, 0);

  // Toutes les vidéos référencées doivent avoir été envoyées EN ENTIER PAR CE
  // COMPTE. Envoi manquant = 410 + code : le navigateur sait qu'il doit
  // renvoyer CETTE vidéo (et pas tout, comme pour une erreur de manifeste).
  const nVideos = Math.max(...jobs.map((j) => j.video)) + 1;
  const ids = Array.isArray(raw.uploads) ? raw.uploads : [];
  const files: string[] = [];
  const missing: number[] = [];
  // Seules les vidéos cochées quelque part comptent : une vidéo envoyée mais
  // utilisée par aucun montage n'est ni exigée, ni copiée, ni analysée.
  const usedVideos = new Set(jobs.map((j) => j.video));
  for (let i = 0; i < nVideos; i++) {
    if (!usedVideos.has(i)) { files.push(""); continue; }
    const abs = await resolveUpload(storeKey, ids[i]);
    if (!abs) missing.push(i);
    files.push(abs ?? "");
  }
  if (missing.length) {
    return NextResponse.json({ error: await feT(`Vidéo ${missing[0] + 1} introuvable sur le serveur : elle va être renvoyée.`), code: "UPLOAD_MISSING", missing }, { status: 410 });
  }
  const names = Array.isArray((raw as { names?: unknown }).names) ? (raw as { names: unknown[] }).names : [];
  // Sons ajoutés (par vidéo) : envoyés comme les rushes (même tuyau). Perdu →
  // le navigateur renvoie CE son (code dédié), comme une vidéo.
  const sounds = new Map<number, SoundIn & { path: string }>();
  const missingSounds: number[] = [];
  for (const [i, o] of videoOpts.entries()) {
    if (!o?.sound || !usedVideos.has(i)) continue;
    const abs = await resolveUpload(storeKey, o.sound.upload);
    if (!abs) missingSounds.push(i);
    else sounds.set(i, { ...o.sound, path: abs });
  }
  if (missingSounds.length) {
    return NextResponse.json({ error: await feT("Le son ajouté est introuvable sur le serveur : il va être renvoyé."), code: "SOUND_MISSING", missing: missingSounds }, { status: 410 });
  }
  const aiMaskVideos = new Set(videoOpts.flatMap((o, i) => (o?.aiMask ? [i] : [])));

  // ── QUOTA : 1 vidéo produite = 1 vidéo (même compteur que la duplication et
  // l'Éditeur IA ; Pro = illimité). RÉSERVÉ avant de produire ; chaque rendu
  // livré est noté au carnet (setDelivered) et le reste est RENDU à la fin —
  // ou au redémarrage du serveur, sans jamais rendre ce qui a été livré.
  const usage = await reserveUsage(user.id, "videos", nRenders);
  if (!usage.allowed) return NextResponse.json({ error: usage.message || await feT("Quota atteint."), quota: true }, { status: 402 });
  const ledger = await openJob({ kind: "ai_editor_render", userId: user.id, label: `fast-edit ×${nRenders}`, quota: { type: "videos", count: nRenders, trialCredit: usage.trialCredit === true } });

  const batch: Batch = {
    id: crypto.randomBytes(12).toString("hex"), storeKey, createdAt: Date.now(),
    status: "preparing", step: "Préparation des vidéos…", projectId: null, jobs: [], notes: [], error: null, tokensCents: 0,
    chargedIncluded: 0, chargedBalance: 0, payerId, renders: 0,
  };
  BATCHES.set(batch.id, batch);
  void prepareAndLaunch({ batch, userId: user.id, storeKey, jobs, docs, files, names, nVariants, variantsOf, varyCaption, variantAi, varyRush, rushOpts, ledger, payerId, plan, sounds, aiMaskVideos });
  return NextResponse.json({ batchId: batch.id, renders: nRenders });
}

/** Erreur « attendue » de la préparation : son message va tel quel à l'écran. */
class PrepError extends Error {}
/** Annulation demandée : levée à la prochaine étape de la préparation. */
class Cancelled extends Error {}

/** Préparation + lancement d'une série, EN TÂCHE DE FOND (voir Batch). */
async function prepareAndLaunch(o: {
  batch: Batch; userId: string; storeKey: string; jobs: JobIn[]; docs: Map<string, TemplateDoc>;
  files: string[]; names: unknown[]; nVariants: number; varyCaption: boolean; variantAi: boolean; varyRush: boolean; rushOpts: RushOptions; ledger: Awaited<ReturnType<typeof openJob>>;
  payerId: string; plan: string | null; variantsOf: Map<string, number>;
  sounds: Map<number, SoundIn & { path: string }>; aiMaskVideos: Set<number>;
}) {
  const { batch, userId, storeKey, jobs, docs, files, names, nVariants, variantsOf, varyCaption, variantAi, varyRush, rushOpts, ledger, payerId, plan, sounds, aiMaskVideos } = o;
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "duup_fe_"));
  // Matières déjà copiées : supprimées si le lancement échoue en route.
  const added: string[] = [];
  let projectId: string | null = null;
  const started: RenderJob[] = [];
  // Point d'arrêt : appelé entre chaque étape (une étape en cours — sonde,
  // transcription, appel IA — se termine d'abord, quelques secondes au plus).
  const stop = () => { if (batch.cancel) throw new Cancelled(); };
  try {
    stop();
    const project = await createProject(storeKey, { origin: "fastedit" });
    projectId = project.id;
    const nVideos = files.length;

    // ── Rushes : copiés dans le projet + durée / format (+ voix si besoin) ──
    const needWords = new Set(jobs.filter((j) => docs.get(j.templateId)!.elements.some((e) => e.kind === "subtitles")).map((j) => j.video));
    const vids: ({ materialId: string; dur: number; portrait: boolean; words: Word[] | null; frames: Frames } | null)[] = [];
    const nUsed = files.filter(Boolean).length;
    let done = 0;
    for (let i = 0; i < nVideos; i++) {
      const p = files[i];
      if (!p) { vids.push(null); continue; } // vidéo cochée nulle part
      stop();
      batch.step = `Préparation des vidéos (${++done} / ${nUsed})…`;
      const ext = path.extname(p).toLowerCase() || ".mp4";
      const { dur, portrait } = await probeVideo(p);
      if (!(dur > 0.3)) throw new PrepError(`Vidéo ${i + 1} illisible.`);
      // Le moteur refuse au-delà de VARIANT_MAX_SEC — mais seulement APRÈS la
      // conversion (2 min pour une vidéo HDR) : on prévient tout de suite.
      if (dur > VARIANT_MAX_SEC + 2) {
        const mmss = `${Math.floor(dur / 60)} min ${String(Math.round(dur % 60)).padStart(2, "0")}`;
        throw new PrepError(`Vidéo ${i + 1} trop longue (${mmss}) : Fast Edit monte des vidéos de ${VARIANT_MAX_SEC} s maximum. Coupe-la puis réessaie.`);
      }
      stop();
      let words: Word[] | null = null;
      if (needWords.has(i) && isDeepgramAvailable()) {
        const tr = await transcribeViaDeepgram(p).catch(() => null);
        words = tr?.words?.map((w) => ({ text: w.text, startSec: w.startSec, endSec: w.endSec })) ?? null;
      }
      stop();
      const name = typeof names[i] === "string" ? String(names[i]).slice(0, 200) : `video-${i + 1}${ext}`;
      const mat = await addMaterial(storeKey, project.id, { srcPath: p, ext, name, kind: "video", desc: "", analysis: null, status: "ready" });
      if (!mat) throw new PrepError("Copie de la vidéo impossible.");
      added.push(mat.id);
      // 3 miniatures pour la lisibilité (contraste texte / image, sans IA).
      const frames = await sampleFrames(ffmpegBinPath(), p, dur).catch(() => [] as Frames);
      vids.push({ materialId: mat.id, dur, portrait, words, frames });
    }

    // ── Sons ajoutés → une matière audio par fichier (le même son choisi pour
    // plusieurs vidéos n'est copié qu'une fois), posée sur les montages de SA vidéo ──
    const soundTracks = new Map<number, EditAudioTrack>();
    const soundMats = new Map<string, string>(); // chemin d'envoi → matière
    for (const [vi, sound] of sounds) {
      stop();
      batch.step = "Préparation du son…";
      let matId = soundMats.get(sound.path);
      if (!matId) {
        const { stderr } = await probeInfo(sound.path, ffmpegBinPath(), "fast-edit").catch(() => ({ stderr: "" }));
        if (!/Audio:/.test(stderr) || !(parseDuration(stderr) > 0.2)) throw new PrepError(`Le son ajouté à la vidéo ${vi + 1} est illisible : essaie un MP3 ou un M4A.`);
        const ext = path.extname(sound.path).toLowerCase() || ".mp3";
        const mat = await addMaterial(storeKey, project.id, { srcPath: sound.path, ext, name: `son${ext}`, kind: "audio", desc: "", analysis: null, status: "ready" });
        if (!mat) throw new PrepError("Copie du son impossible.");
        added.push(mat.id);
        matId = mat.id;
        soundMats.set(sound.path, matId);
      }
      // Par-dessus : mélangé au son de la vidéo, au volume choisi (pas de baisse
      // automatique : un bruit de fond constant la déclenchait en continu et la
      // musique devenait inaudible). Remplacer : le son d'origine est coupé
      // tant que le son ajouté joue.
      soundTracks.set(vi, sound.mode === "replace"
        ? { materialId: matId, mode: "replace", volume: Math.max(0.3, sound.volume), role: "music", fadeOut: 0.5 }
        : { materialId: matId, mode: "mix", volume: sound.volume, role: "music", fadeOut: 0.5 });
    }

    // ── Images des templates (logos, stickers) → matières image ──
    const imageMats = new Map<string, Record<string, string>>();
    for (const [tid, doc] of docs) {
      stop();
      const map: Record<string, string> = {};
      for (const el of doc.elements) {
        if (el.kind !== "image") continue;
        const m = el.src.match(/^data:image\/(png|jpeg|webp|gif);base64,(.+)$/);
        if (!m) continue;
        // Ré-encodée en PNG : tout ce qui n'est pas une vraie image est écarté
        // (ffmpeg ne reçoit jamais d'octets arbitraires envoyés par un client).
        const p = path.join(tmp, `img_${el.id}.png`);
        const sharp = (await import("sharp")).default;
        const ok = await sharp(Buffer.from(m[2], "base64"), { animated: false, limitInputPixels: 40_000_000 }).png().toFile(p).then(() => true, () => false);
        if (!ok) continue;
        const mat = await addMaterial(storeKey, project.id, { srcPath: p, ext: ".png", name: `image-${el.id}`, kind: "image", desc: "", analysis: null, status: "ready" });
        if (mat) { map[el.id] = mat.id; added.push(mat.id); }
      }
      imageMats.set(tid, map);
    }

    // ── Fiches de variantes : UN appel IA par template (ou zéro si déjà
    // enregistrées), appliquées ensuite à TOUTES les vidéos du lot. Avec
    // « Varier la caption », un appel de plus par TEXTE différent (une caption
    // par vidéo = ses propres reformulations), en gardant les MÊMES styles. ──
    const valuesKey = (v: Record<string, string>) => JSON.stringify(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)));
    const sheetsOf = new Map<string, ResolvedSheets>(); // templateId::valuesKey
    const notes: string[] = [];
    if (nVariants > 1) {
      batch.step = "Création des variantes…";
      // Débit au fil des appels, arrondi au centime sur le CUMUL de la série
      // (un appel coûte ~1 à 3 c : arrondi appel par appel, on surfacturerait).
      const biller = turnBiller(payerId, plan, { feature: "fast_edit", batch: batch.id }, { reason: "fast_edit", model: VARIANTS_MODEL });
      const total: TurnUsage = emptyUsage();
      let pending: TurnUsage = emptyUsage();
      const add = (a: TurnUsage, u: TurnUsage) => { a.input += u.input; a.output += u.output; a.cacheRead += u.cacheRead; a.cacheWrite += u.cacheWrite; a.usd += u.usd; };
      let noTokens = false;
      for (const [tid, doc] of docs) {
        if (variantsOf.get(tid) === 1) continue; // pas de texte à varier
        const groups = new Map<string, Record<string, string>>();
        for (const j of jobs) if (j.templateId === tid) groups.set(varyCaption ? valuesKey(j.values) : "", j.values);
        let first: ResolvedSheets | null = null;
        // Directeur artistique : il regarde le milieu de la 1re vidéo de ce template.
        const vi = jobs.find((j) => j.templateId === tid)?.video ?? -1;
        const frame = !variantAi ? undefined : vi >= 0 && files[vi] ? await grabFrameJpeg(ffmpegBinPath(), files[vi]!, (vids[vi]?.dur ?? 1) / 2).catch(() => null) : null;
        for (const [k, values] of groups) {
          stop();
          // Plus de tokens (ni offerts, ni solde) : pas d'appel IA, la série part quand même.
          const allowAi = !noTokens && (await biller.allowance().catch(() => null))?.canSend !== false;
          const r = await resolveSheets({ userId, storeKey, templateId: tid, doc, count: nVariants, captions: varyCaption ? values : undefined, allowAi, seed: batch.id, ...(first || frame === undefined ? {} : { frame }) });
          if (r.usage) {
            add(total, r.usage); add(pending, r.usage);
            const due = usageCents(total) - batch.tokensCents;
            if (due > 0) {
              batch.tokensCents += due;
              const u = pending; pending = emptyUsage();
              const got = await biller.charge(due, u).catch((e) => { console.error("[fast-edit/render] débit tokens", e); return null; });
              if (got) { batch.chargedIncluded += got.included; batch.chargedBalance += got.balance; }
            }
          }
          if (r.error === "tokens épuisés") noTokens = true;
          const sheets = first ? first.sheets.map((s, i) => ({ ...s, captions: r.sheets[i]?.captions })) : r.sheets;
          if (!first) first = r;
          sheetsOf.set(`${tid}::${k}`, { ...r, sheets });
          if (r.error === "tokens épuisés") notes.push("Plus de tokens IA : styles des variantes tirés au hasard dans les règles, captions non reformulées. Recharge dans « Plan & tokens ».");
          else if (r.error && varyCaption) notes.push("L'IA n'a pas pu reformuler certaines captions : le texte d'origine est gardé.");
        }
      }
      await biller.flush().catch(() => {});
    }

    stop();
    // ── Tous les plans d'abord (une erreur ici ne laisse aucun rendu lancé),
    // puis un rendu par case cochée ET par variante. ──
    batch.step = "Lancement des montages…";
    const plans: { ji: number; k: number; plan: ReturnType<typeof buildPlan>; templateId: string | null }[] = [];
    let fixed = 0;
    // Miroir 1 montage sur 2 PAR VIDÉO : compté sur tous les montages d'une même
    // vidéo (templates × variantes), pas seulement sur ses variantes — avec
    // plusieurs templates en 1 variante, aucun n'était inversé (Sten 14/12).
    const nthOfVideo = new Map<number, number>();
    for (const [ji, j] of jobs.entries()) {
      const v = vids[j.video]!;
      const base = docs.get(j.templateId)!;
      const sheets = sheetsOf.get(`${j.templateId}::${varyCaption ? valuesKey(j.values) : ""}`)?.sheets ?? [];
      const nv = variantsOf.get(j.templateId) ?? 1;
      for (let k = 0; k < nv; k++) {
        const nth = nthOfVideo.get(j.video) ?? 0;
        nthOfVideo.set(j.video, nth + 1);
        const sheet = k > 0 ? sheets[k - 1] : undefined;
        const doc = sheet ? applySheet(base, sheet) : base;
        const values = sheet?.captions ? { ...j.values, ...sheet.captions } : j.values;
        const plan = buildPlan(doc, {
          materialId: v.materialId, durationSec: v.dur, portrait: v.portrait, words: v.words,
          imageMaterials: imageMats.get(j.templateId) ?? {}, values,
          ...(varyRush ? { rush: randomRush(v.dur, nth, rushOpts) } : {}),
          label: (j.label || undefined) && (nv > 1 ? `${j.label} · V${k + 1}` : j.label),
        });
        const soundTrack = soundTracks.get(j.video);
        if (soundTrack) plan.audioTracks = [...(plan.audioTracks ?? []), soundTrack];
        // Anti-détection IA : passe de finition du moteur (sortie 1080p ; la
        // qualité, elle, se choisit au téléchargement).
        if (aiMaskVideos.has(j.video)) plan.export = { aiMask: true };
        fixed += ensureLegible(plan, v.frames).length;
        plans.push({ ji, k, plan, templateId: j.base ? null : j.templateId });
      }
    }
    stop(); // dernier point d'arrêt : la boucle ci-dessous lance tout d'un coup (synchrone)
    const tplOf = new Map<RenderJob, string>(); // montage → template perso / public
    const out: Batch["jobs"] = [];
    for (const { ji, k, plan, templateId } of plans) {
      // Chaque rendu livré est noté au carnet TOUT DE SUITE : un redémarrage
      // du serveur ne rend alors que le quota des rendus non livrés.
      const job = startRenderJob(storeKey, project.id, plan, { onDone: () => ledger.setDelivered(ledger.delivered + 1) });
      started.push(job);
      out.push({ jobId: job.id, job: ji, variant: k + 1 });
      if (templateId) tplOf.set(job, templateId);
    }
    const noText = [...variantsOf].filter(([, n]) => n === 1).length;
    if (nVariants > 1 && noText) notes.push(noText === 1 ? "1 template n'a aucun texte : une seule version (les variantes changent le style des textes), une seule vidéo comptée." : `${noText} templates n'ont aucun texte : une seule version chacun (les variantes changent le style des textes), une seule vidéo comptée.`);
    if (fixed) notes.push(fixed === 1 ? "Lisibilité : contour ajouté sur 1 texte peu contrasté avec l'image." : `Lisibilité : contour ajouté sur ${fixed} textes peu contrastés avec l'image.`);
    const subsWithoutVoice = [...needWords].filter((i) => !vids[i]?.words?.length).length;
    if (subsWithoutVoice) notes.push(subsWithoutVoice === 1 ? "1 vidéo sans voix détectée : pas de sous-titres dessus." : `${subsWithoutVoice} vidéos sans voix détectée : pas de sous-titres dessus.`);

    batch.projectId = project.id;
    batch.jobs = out;
    batch.renders = out.length;
    batch.notes = [...new Set(notes)];
    batch.status = "launched";
    batch.step = "";
    // Facturation à la LIVRAISON : on attend la fin de chaque rendu (en tâche
    // de fond) et on rend le quota des montages ratés. Le compteur « utilisé
    // X fois » des templates suit la même règle (seuls les montages LIVRÉS).
    void settleWhenDone(started, ledger, userId, storeKey, tplOf);
  } catch (e) {
    const cancelled = e instanceof Cancelled;
    batch.status = cancelled ? "cancelled" : "failed";
    batch.step = "";
    batch.error = cancelled ? null : e instanceof PrepError ? e.message : "Le lancement a échoué : réessaie.";
    if (!cancelled && !(e instanceof PrepError)) console.error("[fast-edit/render] préparation", e);
    if (started.length) {
      // Des rendus sont partis malgré tout : ils seront facturés à la livraison.
      void settleWhenDone(started, ledger, userId, storeKey, new Map());
    } else {
      // Échec avant le 1er rendu : rien n'est facturé, rien ne reste sur le disque
      // (les envois, eux, restent : l'utilisateur peut relancer sans tout renvoyer).
      await ledger.settle("failed", 0, cancelled ? "série Fast Edit annulée par le user" : "lancement Fast Edit interrompu").catch(() => {});
      if (projectId) for (const id of added) await removeMaterial(storeKey, projectId, id).catch(() => {});
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    if (started.length) {
      // Les rushes sont dans le projet : les envois d'origine ne servent plus.
      for (const f of files) await fs.rm(f, { force: true }).catch(() => {});
      for (const snd of sounds.values()) await fs.rm(snd.path, { force: true }).catch(() => {});
    }
  }
}

/** Attend la fin de tous les rendus d'une série, puis facture ce qui est livré. */
async function settleWhenDone(started: RenderJob[], ledger: Awaited<ReturnType<typeof openJob>>, userId: string, storeKey: string, tplOf: Map<RenderJob, string>) {
  try {
    for (const job of started) while (job.status === "running") await waitForJob(job, 60_000);
    const delivered = started.filter((j) => j.status === "done").length;
    await ledger.settle(delivered ? "done" : "failed", delivered);
    const uses: Record<string, number> = {};
    for (const j of started) {
      const tid = tplOf.get(j);
      if (tid && j.status === "done") uses[tid] = (uses[tid] ?? 0) + 1;
    }
    if (Object.keys(uses).length) await recordUses(uses).catch(() => {});
    if (delivered) {
      void logUsageEvent(userId, "videos", delivered, { storeKey, origin: "ai_editor" });
      void logAiEditorRender(userId, { storeKey, qty: delivered });
    }
  } catch (e) {
    await ledger.settle("failed", 0, (e as Error)?.message).catch(() => {});
  }
}

export async function DELETE(req: NextRequest) {
  const g = await fastEditGate(); // pas le contrôle de plan : annuler reste toujours possible
  if (g.error) return g.error;
  const { storeKey } = await editorScopeForUser(g.user!.id, req);
  const b = BATCHES.get(req.nextUrl.searchParams.get("batch") ?? "");
  if (!b || b.storeKey !== storeKey) return NextResponse.json({ error: await feT("Série introuvable.") }, { status: 404 });
  if (b.status === "preparing") {
    b.cancel = true;
    b.step = "Annulation…";
    return NextResponse.json({ status: "cancelling" });
  }
  if (b.status !== "launched") return NextResponse.json({ status: b.status }); // échouée / annulée : rien à arrêter
  if (b.stopped) return NextResponse.json({ status: "stopped", cancelled: 0, running: 0, refundedCents: 0 });
  // « Tout arrêter » : on vide la file, les montages déjà en encodage vont au bout.
  let cancelled = 0, running = 0;
  for (const { jobId } of b.jobs) {
    const j = jobId ? getRenderJob(jobId) : null;
    if (!j || j.userId !== storeKey || j.status !== "running") continue;
    if (isQueued(j)) { if (cancelRenderJob(j) === "cancelled") cancelled++; }
    else running++;
  }
  b.stopped = true;
  const refundedCents = await refundStopped(b, cancelled);
  return NextResponse.json({ status: "stopped", cancelled, running, refundedCents });
}

/** Rembourse les tokens IA des vidéos annulées, au prorata des rendus lancés :
 *  les variantes sont écrites une fois pour toute la série, donc chaque vidéo en
 *  porte une part égale. Les vidéos livrées (ou en cours) restent facturées.
 *  Même découpage que le débit : la part prise sur le volume inclus est rendue
 *  au volume (includedCents négatif), la part payée revient sur le solde. */
async function refundStopped(b: Batch, cancelled: number): Promise<number> {
  if (cancelled <= 0 || b.renders <= 0 || b.tokensCents <= 0) return 0;
  const ratio = Math.min(1, cancelled / b.renders);
  const inc = Math.floor(b.chargedIncluded * ratio);
  const bal = Math.floor(b.chargedBalance * ratio);
  if (inc + bal <= 0) return 0;
  const r = await recordTransaction({
    userId: b.payerId, deltaCents: bal, reason: "fast_edit",
    metadata: { feature: "fast_edit", batch: b.id, refund: true, cancelledVideos: cancelled, renders: b.renders, includedCents: -inc, chargedCents: -bal, costCents: -(inc + bal) },
  }).catch((e) => ({ ok: false as const, error: String(e), balanceCents: 0 }));
  if (!r.ok) { console.error("[fast-edit/render] remboursement tokens", r.error); return 0; }
  b.tokensCents = Math.max(0, b.tokensCents - inc - bal);
  b.chargedIncluded -= inc; b.chargedBalance -= bal;
  return inc + bal;
}

export async function GET(req: NextRequest) {
  const g = await gate();
  if ("error" in g) return g.error;
  const { storeKey } = await editorScopeForUser(g.user!.id, req);
  const batchId = req.nextUrl.searchParams.get("batch");
  if (batchId) {
    const b = BATCHES.get(batchId);
    // Inconnu = serveur redémarré pendant la préparation (le quota a été rendu).
    if (!b || b.storeKey !== storeKey) return NextResponse.json({ status: "unknown" });
    // Messages stockés en français, traduits ici dans la langue du compte.
    const lang = await feLang();
    const tr = (x: string | null) => (x ? feMsg(lang, x) : x);
    return NextResponse.json({
      status: b.status, step: tr(b.step), projectId: b.projectId,
      jobs: b.jobs.map((j) => (j.error ? { ...j, error: tr(j.error) } : j)),
      notes: b.notes.map((n) => feMsg(lang, n)), error: tr(b.error), tokensCents: b.tokensCents,
    });
  }
  const ids = (req.nextUrl.searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, MAX_RENDERS);
  return NextResponse.json({
    jobs: ids.map((id) => {
      const j = getRenderJob(id);
      if (!j || j.userId !== storeKey) return { id, status: "unknown" };
      return {
        id, status: j.cancelled && j.status === "failed" ? "cancelled" : j.status, queued: isQueued(j), position: queuePosition(j),
        variantId: j.result?.variant.id ?? null, durationSec: j.result?.durationSec ?? null,
        poster: j.result?.variant.poster ?? null, error: j.error,
      };
    }),
  });
}
