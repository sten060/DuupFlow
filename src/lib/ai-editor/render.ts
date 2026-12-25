// src/lib/ai-editor/render.ts
//
// Moteur de rendu de l'Éditeur IA. Le Claude du user est le MONTEUR (choisit
// plans, timings, captions, mouvement, colorimétrie) ; ce moteur EXÉCUTE le plan.
//
// Capacités (retours du Claude monteur) :
//  · create_variant renvoie des KEYFRAMES du rendu + la durée réelle.
//  · captions STYLABLES : outline (contour) / box (fond), taille libre, couleur,
//    contour (couleur+épaisseur), position libre x/y en %, alignement.
//  · IMAGES : mouvement (zoomIn/zoomOut/panLeft/panRight) + intensité, et cadrage
//    (contain / cover / blurFill).
//  · COLORIMÉTRIE globale : saturation / contraste / luminosité / grain / vignette.
//  · GLOBAL : fps, couleur de fond.
//  · AUDIO conservé (son des plans vidéo ; silence pour images) + pistes
//    MULTIPLES posées sur la timeline (audioTracks : musique, voix off, sfx).
//
// Captions rasterisées en PNG (sharp) + overlay — portable (pas de drawtext).

import fs from "fs/promises";
import fsSync from "fs";
import { createHash } from "crypto";
import os from "os";
import path from "path";
import { runFFmpeg, ffmpegBinPath } from "@/lib/studio/pipeline";
import { acquireHeavySlot, releaseHeavySlot, heavyStats } from "@/lib/cpu-budget";
import { capFfmpegThreads, runGatedFfmpeg } from "@/lib/ffmpeg-gate";
import { FONT_FAMILY, resolveFontKey } from "./font-catalog";
import { getProject, materialAbsPath, addVariant, projectPaths } from "./store";
import { prepareCounterWatermark, resolveWatermarkOverlay } from "@/app/dashboard/videos/watermark";
import { buildOverlayFilterComplex } from "@/app/dashboard/videos/overlays";
import { EXPORT_SHORT_EDGES, type EditExport } from "./plan-types";
import type { ProjectVariant } from "./store";

// Types du plan de montage : CENTRALISÉS dans plan-types.ts (le vocabulaire des
// primitives, partagé entre moteur, schéma MCP et futur éditeur manuel).
// Ré-exportés ici pour compat : les importeurs historiques passent par "./render".
import {
  OVERLAY_ANIMS, OVERLAY_EASINGS,
  type BlurRegion, type ShakeKick, type SegLayout, type SegOverlay, type ZoomPunch,
  type EditSegment, type CaptionStyle, type CaptionSize, type CaptionFont, type EmojiStyle, type CaptionFill,
  type EditCaption, type ColorGrade, type EditPlan, type OutKeyframe,
  type SegMotion, type SegFit, type AudioDuck, type EditAudioTrack,
  planAudioTracks,
} from "./plan-types";
export * from "./plan-types";

/** Extrait de la sortie d'erreur ffmpeg les lignes qui NOMMENT la cause.
 *  ⚠ Leçon du 14/08/2026 : on ne journalisait que la FIN du stderr, or ffmpeg y
 *  met son épilogue (« Terminating thread with return code -22 ») — inexploitable.
 *  La ligne utile (« Input link parameters do not match », « No such filter »)
 *  est en TÊTE. On a perdu une session à voir un « -22 » sans savoir pourquoi. */
function ffCause(stderr: string, max = 3): string {
  const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const hot = lines.filter((l) =>
    /(error|invalid|do not match|no such filter|failed|unable|cannot|not supported|incompatible|no packets)/i.test(l));
  return ((hot.length ? hot : lines).slice(0, max).join(" | ") || "aucune sortie d'erreur").slice(0, 400);
}

/** Nom de transition xfade pour un plan (null = pas de fond xfade → cut ou glitch).
 *  flash → fondu bref via blanc/noir (fadewhite/fadeblack). glitch = géré à part
 *  (rafale sur l'ouverture du plan, pas un fond xfade) → renvoie null ici. */
// Noms de transitions xfade réellement présents dans ffmpeg 4.4 (@ffmpeg-installer =
// binaire de PROD). Garde-fou : un nom hors de ce set casse TOUTE la passe vidéo (et
// fait perdre les autres transitions) → on retombe en cut plutôt que de risquer ça.
const XFADE_44 = new Set(["fade", "smoothleft", "slideleft", "fadeblack", "fadewhite", "circleopen"]);
function xfadeTransition(seg: { transition?: unknown; flashColor?: string } | undefined): string | null {
  let name: string | null;
  switch (String(seg?.transition ?? "cut")) {
    case "fade": name = "fade"; break;
    case "whipPan": name = "smoothleft"; break;
    case "slide": name = "slideleft"; break;
    // ⚠ "zoomin" N'EXISTE PAS en ffmpeg 4.4 (« Undefined constant ») → circleopen
    // (iris) donne l'à-coup le plus proche parmi les transitions 4.4 valides.
    case "zoomPunch": name = "circleopen"; break;
    case "flash": {
      const c = String(seg?.flashColor ?? "white").toLowerCase().replace("#", "");
      name = (c.includes("black") || c === "000000" || c === "000") ? "fadeblack" : "fadewhite";
      break;
    }
    default: name = null; // cut, glitch
  }
  return name && XFADE_44.has(name) ? name : null;
}

// Enum → nom de FAMILLE (fontconfig la trouve dans public/fonts/ dès que le .ttf
// y est déposé ; sinon repli sur ce qui est dispo, pas de crash).

// Les emojis ne sont PAS rendus par une police (polices couleur COLR/CBDT non
// fiables sous librsvg) : on composite des images (Fluent 3D, cf. plus bas). Si
// aucun asset n'est récupérable, repli sur cette police mono → jamais de tofu.
const EMOJI_TEXT_FALLBACK = "'Noto Emoji', 'Noto Sans'";

const CANVAS: Record<string, [number, number]> = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] };
const IMG_DEFAULT_SEC = 2.5;
const MAX_SEGMENTS = 40;
export const VARIANT_MAX_SEC = 90; // durée max d'une variante (cible short-form)
// B2/L4 : les captions ne passent PLUS par le graphe principal (elles étaient en
// concurrence avec les segments pour le budget d'entrées ffmpeg → au-delà de
// ~10 s de wordByWord, plus AUCUNE caption ne s'affichait). Elles s'appliquent
// en PASSES dédiées sur la vidéo assemblée (chunks de 28 entrées) → le plafond
// remonte à 150 (sous-titrage mot-à-mot d'un 90 s complet).
const MAX_CAPTIONS = 150;
// Plafond d'OPS caption (1 op = 1 image incrustée) : borne le nombre de passes
// (~6 max). Les anims par-mot au-delà sont dégradées en statique — en réservant
// une op par caption restante pour que TOUTES s'affichent.
const MAX_CAPTION_OPS = 160;
/** Version du MOTEUR, renvoyée dans la réponse de create_variant et loguée à
 *  chaque rendu. Sert à répondre en 10 s à « le correctif est-il déployé ? »
 *  sans fouiller les logs. À INCRÉMENTER à chaque changement du filtergraph. */
export const ENGINE_BUILD = "2026-10-03.1-audio-multitrack";
/** Version du binaire ffmpeg RÉELLEMENT utilisé (prod ≠ local possible : env
 *  FFMPEG_BIN, ffmpeg système…). Lue une fois, pour les diagnostics. */
let _ffv: string | null = null;
async function ffmpegVersion(): Promise<string> {
  if (_ffv) return _ffv;
  try {
    // `-version` écrit sur STDOUT (non capturé) → on provoque la BANNIÈRE, qui
    // part sur stderr, via une entrée inexistante et SANS -hide_banner.
    const { stderr } = await runFFmpeg(ffThreaded(["-i", "__duup_probe_version__"]), 10_000, 8000);
    _ffv = (stderr.match(/ffmpeg version (\S+)/)?.[1] ?? "?").slice(0, 24);
  } catch { _ffv = "?"; }
  return _ffv;
}
// Plafond DUR d'entrées ffmpeg pour le rendu final. Au-delà de ~60 inputs,
// ffmpeg sature (file descriptors / threads) et échoue avec
// « Resource temporarily unavailable » — ce qui, sans garde, épuisait aussi le
// process Node et faisait tomber le connecteur pour TOUT le monde. Les captions
// animées par mot (wordByWord/karaoke) qui dépassent ce budget sont dégradées
// en caption statique (1 entrée) au lieu de faire planter le rendu.
const MAX_FFMPEG_INPUTS = 48;
/** Entrées MAX du graphe principal (1 par plan + incrustations). Mesuré en
 *  prod : ffmpeg rend EAGAIN vers 24 décodeurs simultanés. 20 = marge. */
const MAX_SEGMENT_INPUTS = Math.max(4, parseInt(process.env.AI_EDITOR_MAX_SEGMENT_INPUTS ?? "20", 10));

/* ── Garde de concurrence des rendus ────────────────────────────────────────
   Un rendu = un ou plusieurs ffmpeg lourds sur le process du serveur. Sans
   limite, deux/trois rendus simultanés (ou un rendu qui explose en entrées)
   saturaient CPU/RAM/FD et rendaient le connecteur muet pour tous. On borne le
   nombre de rendus concurrents ; les suivants attendent leur tour. */
/* ── Cœurs alloués à ffmpeg (éditeur IA UNIQUEMENT) ──────────────────────────
   Sans limite, ffmpeg s'attribue TOUS les cœurs de la machine (48 vus par le
   conteneur) POUR CHAQUE FICHIER OUVERT : 20 plans × 48 = ~960 fils demandés →
   le système refuse (« Resource temporarily unavailable ») ET la duplication
   vidéo — qui, elle, se limite poliment à 3 fils par tâche — se retrouve
   étouffée (6 tâches expirées à 15 min observées en prod juste après un rendu).
   On applique la même politesse ici. La duplication n'est PAS concernée : elle
   a ses propres réglages (FFMPEG_VCPU / MAX_CONCURRENT_ENCODES). */
const FF_THREADS = Math.max(1, parseInt(process.env.AI_EDITOR_FFMPEG_THREADS ?? "4", 10));
/** Injecte les limites de fils : décodeurs (avant chaque -i), encodeur (avant
 *  le fichier de sortie = dernier argument) et graphe de filtres (global). */
function ffThreaded(args: string[]): string[] {
  // Délègue au guichet unique (lib/ffmpeg-gate) — mêmes règles partout.
  return capFfmpegThreads(args, FF_THREADS);
}
/* Deadline GLOBALE d'un rendu. Sans elle, un plan lourd (rushs 4K + composites)
   pouvait occuper un créneau de concurrence pendant très longtemps : le client
   MCP abandonnait (« the connector's server isn't responding »), le user
   relançait, et chaque tentative empilait un rendu fantôme jusqu'à saturer les
   2 créneaux — plus AUCUN outil ne répondait. On échoue proprement avec un
   message exploitable plutôt que de bloquer tout le monde. */
const RENDER_DEADLINE_MS = Math.max(60_000, parseInt(process.env.AI_EDITOR_RENDER_DEADLINE_MS ?? "480000", 10));
/* Le créneau vit dans le budget CPU COMMUN à la machine (src/lib/cpu-budget.ts),
   partagé avec la duplication : avant, chaque module avait sa file et ignorait
   l'autre → aux heures de pointe les deux saturaient les mêmes cœurs. */
/** `signal` : un rendu annulé pendant qu'il ATTEND son tour quitte la file tout
 *  de suite (sans ça, il attendait qu'un créneau se libère pour s'arrêter). */
function acquireRenderSlot(signal?: AbortSignal): Promise<void> {
  return acquireHeavySlot("render", signal);
}
function releaseRenderSlot() {
  releaseHeavySlot("render");
}
/** État de la file, pour que le MCP puisse DIRE qu'un rendu attend son tour.
 *  Sans ça, un rendu en file était annoncé « en cours » : le user croyait le
 *  serveur bloqué (vu le 20/08 : 3 rendus en attente derrière 2 actifs, un 6e
 *  lancé « seul » a paru mettre 10 min alors qu'il faisait simplement la queue). */
export function renderSlotStats(): { active: number; max: number; waiting: number } {
  return heavyStats().render;
}
const SIZE_RATIO: Record<CaptionSize, number> = { s: 0.048, m: 0.058, l: 0.072 };
const num = (v: unknown, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hex = (v: unknown, d: string) => (typeof v === "string" && /^#?[0-9a-fA-F]{3,8}$/.test(v) ? (v.startsWith("#") ? v : `#${v}`) : d);

/* ── Polices : sharp/librsvg n'a AUCUNE police système en prod (Railway) → le
   texte SVG sortait en carrés (tofu). On embarque les polices dans public/fonts/
   et on restreint fontconfig À CE dossier : fontconfig indexe toutes les familles
   présentes (Noto Sans, Poppins, Anton, … + Noto Emoji en repli ultime) et fait
   le repli entre elles — jamais de tofu, sans rien installer sur Railway. Déposer
   un nouveau .ttf dans public/fonts/ suffit à activer la famille correspondante. */
const FONT_DIR = path.join(process.cwd(), "public", "fonts");
const FONT_CACHE = path.join(os.tmpdir(), "duup_fontcache");
const FONT_CONF = path.join(FONT_CACHE, "duup-fonts.conf");
/* La config est écrite de façon SYNCHRONE au chargement du module, AVANT que
   quiconque ne rende du texte : fontconfig se lit une seule fois par processus
   (au 1er rendu texte de librsvg) et garde le résultat jusqu'au redémarrage.
   Bug 13/12/2026 : l'ancienne version (async, drapeau posé avant l'écriture)
   laissait un 2e rendu simultané partir avant que le fichier existe → serveur
   tout neuf (juste après un déploiement) SANS AUCUNE police jusqu'au prochain
   redémarrage : fonds de texte visibles, lettres absentes. */
function writeFontConf(): void {
  try {
    fsSync.mkdirSync(FONT_CACHE, { recursive: true });
    fsSync.writeFileSync(FONT_CONF, `<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>${FONT_DIR}</dir>
  <cachedir>${FONT_CACHE}</cachedir>
</fontconfig>
`, "utf8");
  } catch (e) {
    console.warn("[ai-editor/render] config police:", (e as Error)?.message);
  }
}
writeFontConf();
process.env.FONTCONFIG_FILE = FONT_CONF;
/** Garde-fou : si le fichier a disparu (ménage de /tmp), on le réécrit. */
async function ensureFonts(): Promise<void> {
  if (!fsSync.existsSync(FONT_CONF)) writeFontConf();
}

/* ── Emojis en COULEUR compositée dans le SVG (image data-URI, pas de police
   couleur). Set principal : Apple/iPhone via emoji-datasource-apple (PNG 64 px,
   le set qu'utilise Slack) — les contenus doivent ressembler à des créations
   iPhone, donc les emojis aussi. Replis en cascade : Fluent 3D (MIT, map générée
   public/fluent-emoji/map.json) puis Twemoji (CC-BY 4.0, SVG) puis police mono
   → jamais de tofu. Tout est récupéré au CDN jsDelivr puis mis en cache
   disque + mémoire. Si le 64 px s'avère trop juste (gros emojis pixelisés),
   le plan B décidé est l'extraction 160 px depuis la police Apple Color Emoji
   (voir README, section emojis). */
const _seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
// Emoji = pictogramme, OU touche (« 1️⃣ » : U+20E3), OU drapeau (lettres
// régionales 🇫🇷), OU caractère forcé en emoji par le sélecteur FE0F (« ©️ »).
// Sans les 3 derniers, ces emojis partaient en TEXTE (gros pavé blanc).
const EMOJI_RE = /\p{Extended_Pictographic}|\u20E3|\p{Regional_Indicator}/u;
const isEmojiGrapheme = (g: string) => EMOJI_RE.test(g);
/** Code-point d'un grapheme (règle Twemoji : retire FE0F sauf séquence ZWJ). Sert
 *  de clé pour la map Fluent ET de nom de fichier Twemoji. Ex "🔥"→"1f525". */
function twemojiName(g: string): string {
  const s = g.indexOf("‍") < 0 ? g.replace(/️/g, "") : g;
  const cps: string[] = [];
  for (const ch of s) cps.push(ch.codePointAt(0)!.toString(16));
  return cps.join("-");
}
/** Noms de fichier candidats du set Apple (emoji-datasource garde le FE0F dans
 *  ses noms — "2764-fe0f.png" — là où Twemoji le retire ; on tente donc le
 *  grapheme brut, la variante +fe0f pour un emoji tapé sans sélecteur, et la
 *  variante sans teinte de peau en dernier recours). */
function appleNames(g: string): string[] {
  const cps: string[] = [];
  for (const ch of g) cps.push(ch.codePointAt(0)!.toString(16).padStart(4, "0")); // fichiers Apple : « 0023-fe0f-20e3 », « 00a9-fe0f »
  const raw = cps.join("-");
  // Le sélecteur FE0F (ajouté par le clavier emoji du Mac/iPhone : « ♒️ »)
  // est présent OU absent selon l'emoji dans les noms de fichiers Apple
  // (2652.png mais 2764-fe0f.png) : on essaie toutes les variantes.
  const noFe = cps.filter((c) => c !== "fe0f").join("-");
  const out = [raw, noFe];
  if (cps.length === 1 && !raw.includes("fe0f")) out.push(`${raw}-fe0f`);
  if (cps.length >= 1 && noFe && !noFe.includes("-")) out.push(`${noFe}-fe0f`);
  // Séquences : FE0F seulement sur le 1er code-point (ex. 1f3f3-fe0f-200d-…).
  const firstFe = cps.length > 1 ? [cps[0], "fe0f", ...cps.slice(1).filter((c) => c !== "fe0f")].join("-") : "";
  if (firstFe) out.push(firstFe);
  for (const n of [...out]) { const ns = n.replace(/-1f3f[b-f]/g, ""); if (ns !== n) out.push(ns); }
  return [...new Set(out.filter(Boolean))];
}
const EMOJI_CACHE_DIR = path.join(os.tmpdir(), "duup_emoji");
const APPLE_BASE = "https://cdn.jsdelivr.net/npm/emoji-datasource-apple@16.0.0/img/apple/64/";
// Set Apple EMBARQUÉ dans le projet (assets/emoji, MIT) : lu avant tout réseau.
const APPLE_LOCAL_DIR = path.join(process.cwd(), "assets", "emoji", "apple-64");
/** Index du set embarqué : nom exact → nom, et « ~clé sans FE0F » → nom. Un
 *  emoji se retrouve donc qu'il soit tapé avec ou sans sélecteur invisible. */
let _appleIdx: Promise<Map<string, string>> | null = null;
const appleNoFe = (g: string) => [...g].map((ch) => ch.codePointAt(0)!.toString(16).padStart(4, "0")).filter((c) => c !== "fe0f").join("-");
function appleLocalIndex(): Promise<Map<string, string>> {
  return (_appleIdx ??= fs.readdir(APPLE_LOCAL_DIR).then((files) => {
    const m = new Map<string, string>();
    for (const f of files) {
      if (!f.endsWith(".png")) continue;
      const n = f.slice(0, -4);
      m.set(n, n);
      const k = `~${n.split("-").filter((c) => c !== "fe0f").join("-")}`;
      if (!m.has(k)) m.set(k, n);
    }
    return m;
  }).catch(() => new Map<string, string>()));
}
const TWEMOJI_BASE = "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/";
const FLUENT_BASE = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/";
const FLUENT_MAP_FILE = path.join(process.cwd(), "public", "fluent-emoji", "map.json");
const _emojiMem = new Map<string, string | null>();   // clé code-point → data URI (ou null)
let _fluentMap: Record<string, string> | null | undefined; // undefined = pas encore chargé
async function fluentMap(): Promise<Record<string, string> | null> {
  if (_fluentMap !== undefined) return _fluentMap;
  try { _fluentMap = JSON.parse(await fs.readFile(FLUENT_MAP_FILE, "utf8")); }
  catch { _fluentMap = null; }
  return _fluentMap!;
}
/** Récupère un asset (URL) → data URI. Cache disque + mémoire des requêtes en
 *  vol (12 emojis identiques = 1 seul téléchargement). Renvoie `null` si l'asset
 *  N'EXISTE PAS (404) et `undefined` si le réseau a échoué (délai, coupure) :
 *  dans ce cas on ne doit PAS mémoriser le repli — sinon un emoji Apple raté une
 *  fois au premier téléchargement restait en style Microsoft/Twitter pour
 *  toujours (bug « emojis mélangés », 12/12/2026). */
const _assetInflight = new Map<string, Promise<string | null | undefined>>();
/** Disjoncteur par CDN : après une panne réseau, on n'y retourne pas pendant
 *  2 min (sinon chaque emoji × chaque nom candidat × chaque caption repayait
 *  ~30 s d'attente → aperçus en timeout, rendus qui s'éternisent). */
const _hostDownUntil = new Map<string, number>();
async function fetchAssetDataUri(url: string, cacheName: string, mime: string): Promise<string | null | undefined> {
  const file = path.join(EMOJI_CACHE_DIR, cacheName);
  try { const b = await fs.readFile(file); if (b.length > 80) return `data:${mime};base64,${b.toString("base64")}`; } catch {}
  const pending = _assetInflight.get(url);
  if (pending) return pending;
  const host = (() => { try { return new URL(url).host; } catch { return url; } })();
  if ((_hostDownUntil.get(host) ?? 0) > Date.now()) return undefined;
  const p = (async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const r = await fetch(url, { signal: AbortSignal.timeout(5_000) });
        if (r.status === 404) return null;
        if (r.ok) {
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length > 80) {
            await fs.mkdir(EMOJI_CACHE_DIR, { recursive: true }).catch(() => {});
            await fs.writeFile(file, buf).catch(() => {});
            return `data:${mime};base64,${buf.toString("base64")}`;
          }
          return null;
        }
      } catch { /* réseau : on réessaie */ }
      await new Promise((res) => setTimeout(res, 300 * (attempt + 1)));
    }
    _hostDownUntil.set(host, Date.now() + 120_000);
    return undefined;
  })();
  _assetInflight.set(url, p);
  try { return await p; } finally { _assetInflight.delete(url); }
}
/** Data URI d'un emoji selon le style choisi. "apple" : set iPhone puis replis
 *  Fluent → Twemoji ; "3d" : Fluent 3D (PNG) puis repli Twemoji ; "flat" :
 *  Twemoji (SVG) directement. Repli ultime mono via null. Un repli dû à une
 *  panne RÉSEAU n'est jamais mémorisé : le rendu suivant retente le bon set. */
async function emojiImage(grapheme: string, style: EmojiStyle = "apple"): Promise<string | null> {
  const key = twemojiName(grapheme);
  const memKey = `${style}:${key}`;
  if (_emojiMem.has(memKey)) return _emojiMem.get(memKey)!;
  let out: string | null | undefined = null;
  let transient = false;
  // apple : set iPhone d'abord (plusieurs noms candidats, voir appleNames).
  if (style === "apple") {
    const idx = await appleLocalIndex();
    const local = [...appleNames(grapheme).map((n) => (idx.has(n) ? n : null)), idx.get(`~${appleNoFe(grapheme)}`) ?? null].filter(Boolean) as string[];
    for (const name of local) {
      try {
        const b = await fs.readFile(path.join(APPLE_LOCAL_DIR, `${name}.png`));
        if (b.length > 80) { out = `data:image/png;base64,${b.toString("base64")}`; break; }
      } catch { /* pas dans le set embarqué → CDN */ }
    }
    if (!out) for (const name of appleNames(grapheme)) {
      out = await fetchAssetDataUri(`${APPLE_BASE}${name}.png`, `a_${name}.png`, "image/png");
      if (out === undefined) { transient = true; break; } // CDN en panne : inutile d'essayer les autres noms
      if (out) break;
    }
  }
  // 3d (ou repli d'apple) : Fluent (repli teint non listé → emoji de base sans modificateur).
  if (!out && style !== "flat") {
    const map = await fluentMap();
    if (map) {
      const pth = map[key] || map[key.replace(/-1f3f[b-f]/g, "")];
      if (pth) {
        out = await fetchAssetDataUri(FLUENT_BASE + pth.split("/").map(encodeURIComponent).join("/"), `f_${key}.png`, "image/png");
        if (out === undefined && style === "3d") transient = true;
      }
    }
  }
  // Repli (ou style flat) : Twemoji (SVG).
  if (!out) {
    out = await fetchAssetDataUri(TWEMOJI_BASE + key + ".svg", `t_${key}.svg`, "image/svg+xml");
    if (out === undefined && style === "flat") transient = true;
  }
  const res = out ?? null;
  if (!transient) _emojiMem.set(memKey, res);
  return res;
}
/** Durée d'un fondu entre deux plans. Un plan trop court pour porter le
 *  fondu minimal (0,05 s — ex. image de 1 frame) → COUPE franche (0) : un
 *  fondu plus long que le plan faisait reculer toute la timeline et décalait
 *  l'audio (acrossfade plus long que son entrée). */
function transitionLen(want: unknown, a: number, b: number): number {
  const room = Math.min(a, b) * 0.9;
  if (room < 0.05) return 0;
  return clamp(Math.min(num(want, 0.25), room), 0.05, 1.0);
}
/** Découpe une ligne en segments texte / emoji (graphemes consécutifs regroupés). */
function segmentRuns(line: string): Array<{ t: "text"; s: string } | { t: "emoji"; g: string }> {
  const runs: Array<{ t: "text"; s: string } | { t: "emoji"; g: string }> = [];
  let buf = "";
  for (const { segment } of _seg.segment(line)) {
    if (isEmojiGrapheme(segment)) {
      if (buf) { runs.push({ t: "text", s: buf }); buf = ""; }
      runs.push({ t: "emoji", g: segment });
    } else buf += segment;
  }
  if (buf) runs.push({ t: "text", s: buf });
  return runs;
}
/** Largeur d'encre d'un run texte, mesurée par le rasteriseur (police réelle). */
/** Marges transparentes d'une image d'emoji (fractions de sa largeur), en cache.
 *  Les assets ont du vide autour du dessin : en bout de ligne, ce vide + la
 *  marge emojiPad faisaient un fond plus large d'un côté que de l'autre. */
const _emojiInk = new Map<string, { left: number; right: number }>();
async function emojiInk(sharp: typeof import("sharp"), dataUri: string): Promise<{ left: number; right: number }> {
  const hit = _emojiInk.get(dataUri);
  if (hit) return hit;
  let out = { left: 0, right: 0 };
  try {
    const buf = Buffer.from(dataUri.slice(dataUri.indexOf(",") + 1), "base64");
    const meta = await sharp(buf).metadata();
    const { info } = await sharp(buf).ensureAlpha().trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    const W = meta.width ?? 0;
    if (W > 0) {
      const left = -(info.trimOffsetLeft ?? 0);
      out = { left: Math.max(0, left / W), right: Math.max(0, (W - left - info.width) / W) };
    }
  } catch { /* format inattendu : pas d'ajustement */ }
  _emojiInk.set(dataUri, out);
  return out;
}

async function measureInk(sharp: typeof import("sharp"), text: string, attrs: string, fsz: number): Promise<number> {
  if (!text) return 0;
  const spaceW = fsz * 0.26;
  if (!text.trim()) return Math.round(text.length * spaceW); // espaces seuls
  // trim() du rasteriseur enlève les espaces de bord → on les recompte à la main
  // pour préserver l'espacement autour des emojis (runs texte adjacents).
  const edge = (text.length - text.trimStart().length) + (text.length - text.trimEnd().length);
  const w = Math.max(64, Math.ceil(text.length * fsz * 2));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round(fsz * 2.4)}"><text x="0" y="${Math.round(fsz * 1.6)}" ${attrs} fill="#fff">${esc(text)}</text></svg>`;
  try {
    const { info } = await sharp(Buffer.from(svg)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    return info.width + Math.round(edge * spaceW);
  } catch { return Math.round(text.length * fsz * 0.5); }
}

/** Hauteur RÉELLE des capitales et des jambages d'une police (px, à fsz) :
 *  mesurée une fois sur « H » et « gpq » rasterisés. Sert à CENTRER les fonds
 *  sur les lettres visibles — l'ancien calcul (boîte typographique 1 em) mettait
 *  ~3× plus de marge sous la ligne de base qu'au-dessus des capitales. */
const _vMetrics = new Map<string, { cap: number; desc: number; acc: number }>();
async function fontVMetrics(sharp: typeof import("sharp"), attrs: string, fsz: number): Promise<{ cap: number; desc: number; acc: number }> {
  const key = attrs;
  const hit = _vMetrics.get(key);
  if (hit) return hit;
  const base = Math.round(fsz * 1.6);
  const probe = async (txt: string) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(fsz * 6)}" height="${Math.round(fsz * 2.4)}"><text x="${Math.round(fsz * 0.3)}" y="${base}" ${attrs} fill="#fff">${txt}</text></svg>`;
    const { info } = await sharp(Buffer.from(svg)).trim({ threshold: 1 }).toBuffer({ resolveWithObject: true });
    const top = -(info.trimOffsetTop ?? 0);
    return { top, bottom: top + info.height };
  };
  let out = { cap: fsz * 0.72, desc: fsz * 0.2, acc: fsz * 0.9 };
  try {
    const h = await probe("H"), g = await probe("gpq"), a = await probe("ÉÀÔ");
    const cap = base - h.top, desc = g.bottom - base, acc = Math.max(cap, base - a.top);
    if (cap > fsz * 0.3 && cap < fsz * 1.2 && desc >= 0 && desc < fsz * 0.6) out = { cap, desc, acc: Math.min(acc, fsz * 1.3) };
  } catch { /* repli : proportions moyennes */ }
  _vMetrics.set(key, out);
  return out;
}

/** Rasterise une caption stylée : police/poids/interlettrage/interligne/casse,
 *  contour OU boîte, ombre portée, position libre. Emojis couleur (Fluent 3D).
 *  Exportée pour les tests visuels (scripts locaux) — pas d'usage externe en prod. */
export async function captionPng(c: EditCaption, W: number, H: number, outPath: string, emojiStyle: EmojiStyle = "apple", hlWord = -1, hlColor = "",
  /** Largeur de RÉFÉRENCE des tailles « px @1080 » (défaut : la toile). Une
   *  toile plus large que la vidéo (texte qui doit pouvoir déborder du cadre
   *  sans être rogné) garde ainsi les tailles de la vidéo. */
  refW = W): Promise<void> {
  await ensureFonts();
  const sharp = (await import("sharp")).default;

  // Style : sticker (fond OPAQUE très arrondi + padding généreux + gras sans contour) |
  // box (fond) | outline (contour). background="none" → outline (sauf sticker) ; hex → box.
  const sticker = c.style === "sticker";
  let style: "outline" | "box" = c.style === "box" || sticker ? "box" : "outline";
  let boxColor = sticker ? "#ffffff" : "#000000"; // sticker sans background → blanc plein
  if (typeof c.background === "string") {
    if (c.background.toLowerCase() === "none") { if (!sticker) style = "outline"; }
    else { style = "box"; boxColor = hex(c.background, boxColor); }
  }
  // Opacité du fond : DÉFAUT 1 (opaque) — corrige l'ancien fond forcé semi-transparent.
  const boxOpacity = clamp(num(c.backgroundOpacity, 1), 0, 1);

  const size: CaptionSize = c.size === "s" || c.size === "l" ? c.size : "m";
  // `let` et non `const` : la taille DEMANDÉE peut être rabotée plus bas si la
  // caption ne tient pas en deux lignes (cf. AUTO-AJUSTEMENT).
  let fsz = c.fontSize && c.fontSize > 6 ? Math.round((c.fontSize * refW) / 1080) : Math.round(refW * SIZE_RATIO[size]);
  const color = hex(c.color, sticker ? "#111111" : "#ffffff"); // sticker → texte foncé contrasté par défaut
  // D1 : strokeColor "none" OU strokeWidth ≤ 0 = PAS de contour (style ombre
  // douce sans outline — courant dans les réfs). Avant, "none" échouait le parse
  // hex et retombait silencieusement sur un contour noir.
  const noStroke = String(c.strokeColor ?? "").trim().toLowerCase() === "none" || (c.strokeWidth != null && num(c.strokeWidth, 1) <= 0);
  const strokeColor = hex(c.strokeColor, "#000000");
  let strokeW = Math.max(2, Math.round((c.strokeWidth != null ? c.strokeWidth : fsz * 0.16)));
  const align = c.align === "left" ? "start" : c.align === "right" ? "end" : "middle";

  // Police : famille (repli auto si le .ttf n'est pas encore déposé). Les emojis
  // ne passent PAS par la police : ils sont compositée en images (voir plus bas).
  const famKey: CaptionFont = resolveFontKey(c.font) ?? "sans";
  const textFamily = `'${FONT_FAMILY[famKey]}'`;
  const weight = Math.round(clamp(num(c.fontWeight, style === "outline" ? 900 : 800), 100, 900));
  const ls = clamp(num(c.letterSpacing, 0), -20, 40);
  // ── GRAISSE RÉELLEMENT VISIBLE ──────────────────────────────────────────
  // font-weight n'a AUCUN effet quand la famille n'existe qu'en une seule
  // épaisseur — c'est le cas de TOUTES nos polices (un seul .ttf chacune) :
  // demander 900 rendait un texte fin, très loin des réfs short-form massives.
  // On épaissit donc le glyphe nous-mêmes : un contour de la MÊME couleur que
  // le remplissage, proportionnel à la graisse demandée (400 = rien,
  // 900 ≈ 5,5 % de la taille). Marche avec n'importe quelle police.
  const boldFor = (w: number) => Math.max(0, Math.min(1, (w - 400) / 500)) * fsz * 0.055;
  const fauxBold = boldFor(weight);
  const lineMul = clamp(num(c.lineHeight, 1.24), 0.9, 2.2);
  let lineH = Math.round(fsz * lineMul);
  const tf = (s: string) =>
    c.textTransform === "uppercase" ? s.toUpperCase()
    : c.textTransform === "lowercase" ? s.toLowerCase()
    : c.textTransform === "capitalize" ? s.replace(/\p{L}[\p{L}\p{M}'’-]*/gu, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
    : s;

  // ── Spans « designés » : style (couleur/police/italique/poids) PAR MOT ──
  // Quand des spans sont fournis, le texte rendu vient d'eux et chaque mot porte
  // son propre style. `spanTextStyles` liste, DANS L'ORDRE, le style de chaque mot
  // texte (les tokens purement emoji sont ignorés : ils sont rendus en image et
  // ne consomment pas d'index). Cet ordre colle exactement à la séquence de mots
  // émise par la mise en page ci-dessous (compteur `wordIdx`).
  type WStyle = { color?: string; attrs?: string; fsz?: number; bold?: number; fill?: CaptionFill };
  const spans = Array.isArray(c.spans)
    ? c.spans.filter((s): s is NonNullable<typeof s> => !!s && typeof s.text === "string" && s.text.trim().length > 0)
    : [];
  const hasSpans = spans.length > 0;
  const rawText = hasSpans ? spans.map((s) => tf(s.text)).join(" ") : tf(c.text);

  const spanTextStyles: WStyle[] = [];
  if (hasSpans) {
    const lsA = ls ? ` letter-spacing="${ls}px"` : "";
    for (const sp of spans) {
      const spColor = typeof sp.color === "string" ? hex(sp.color, color) : undefined;
      const spKey = resolveFontKey(sp.font);
      const spFam = spKey ? `'${FONT_FAMILY[spKey]}'` : textFamily;
      const spW = sp.weight != null ? Math.round(clamp(num(sp.weight, weight), 100, 900)) : weight;
      const spItalic = sp.italic === true;
      // L2 : taille PAR SPAN (px @1080) — emphase à deux tailles dans un même bloc.
      const spSize = sp.fontSize != null && num(sp.fontSize, 0) > 6 ? Math.round(clamp(num(sp.fontSize, fsz), 8, 300) * refW / 1080) : fsz;
      // On ne pose des attrs que si le span redéfinit la police (famille/poids/
      // italique/taille) ; sinon la police globale (textAttrs) est réutilisée.
      const attrs = spFam !== textFamily || spW !== weight || spItalic || spSize !== fsz
        ? `font-family="${spFam}" font-weight="${spW}" font-size="${spSize}"${spItalic ? ` font-style="italic"` : ""}${lsA}`
        : undefined;
      for (const tok of tf(sp.text).trim().split(/\s+/).filter(Boolean)) {
        const allEmoji = EMOJI_RE.test(tok) && [..._seg.segment(tok)].every((x) => isEmojiGrapheme(x.segment));
        if (allEmoji) continue; // emoji rendu en image → pas de style texte, pas d'index
        spanTextStyles.push({ color: spColor, attrs, fsz: spSize !== fsz ? spSize : undefined, bold: boldFor(spW), fill: sp.fill });
      }
    }
  }
  const perWord = hlWord >= 0 || hasSpans;

  // Découpe en mots ; on COLLE tout mot purement emoji au précédent → un emoji
  // terminal ne part jamais seul à la ligne suivante.
  const estVis = (s: string) => {
    let v = 0;
    for (const { segment } of _seg.segment(s)) v += isEmojiGrapheme(segment) ? 2 : 1;
    return v;
  };
  // On coupe aux espaces ORDINAIRES seulement : les espaces insécables
  // (U+00A0, U+202F, U+2060) tiennent ensemble ce qui ne doit pas être séparé —
  // un montant, une unité, un nom propre.
  // Les retours à la ligne TAPÉS sont des coupures imposées : on découpe en
  // paragraphes, chaque paragraphe commence une nouvelle ligne (l'auteur met
  // en page lui-même, comme dans CapCut). `paraEnd` = index du dernier mot de
  // chaque paragraphe.
  const paragraphs = rawText.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const hasBreaks = paragraphs.length > 1;
  const words: string[] = [];
  const paraEnd = new Set<number>();
  for (const para of paragraphs) {
  const n0 = words.length;
  for (const w of para.split(/[^\S\u00a0\u202f\u2060]+/).filter(Boolean)) {
    const allEmoji = EMOJI_RE.test(w) && [..._seg.segment(w)].every((x) => isEmojiGrapheme(x.segment));
    // Un emoji seul, ou une ponctuation seule, ne part jamais à la ligne : on
    // la recolle au mot précédent.
    const ponctSeule = /^[\p{P}\p{S}]+$/u.test(w) && !allEmoji;
    if ((allEmoji || ponctSeule) && words.length > n0) words[words.length - 1] += " " + w; // l'espace tapé est GARDÉ (« numéro ? » à la française), mais le signe ne part jamais seul à la ligne
    else words.push(w);
  }
  if (words.length > n0) paraEnd.add(words.length - 1);
  }
  // Largeur max d'une ligne, dérivée d'une MESURE RÉELLE de la police (poids +
  // interlettrage exacts) au lieu d'un ratio fixe 0.56em — faux pour les polices
  // larges/display, ce qui laissait les lignes déborder hors cadre. availW garde
  // une marge : le texte ne touche jamais les bords. Repli sur l'ancien estimé.
  // Largeur de ligne imposée (wrapWidth, px @1080) : le plan sait mieux que le
  // moteur où couper (ex. masquer exactement une caption d'origine).
  const availW = c.wrapWidth != null && num(c.wrapWidth, 0) > 0
    ? Math.min(W * 0.96, Math.round((num(c.wrapWidth, 0) * W) / 1080))
    : W * 0.90;
  const measAttrs = `font-family="${textFamily}" font-weight="${weight}" font-size="${fsz}"${ls ? ` letter-spacing="${ls}px"` : ""}`;
  // Largeur d'une « unité visuelle » à la taille demandée. Sert de base au
  // découpage ET à l'auto-ajustement : à l'échelle k, une unité fait unitW × k.
  let unitW = fsz * 0.56;
  try {
    const sample = rawText.replace(/\s+/g, " ").trim().slice(0, 120);
    if (sample) {
      const totalW = await measureInk(sharp, sample, measAttrs, fsz);
      const units = Math.max(1, estVis(sample));
      if (totalW > 0) unitW = totalW / units;
    }
  } catch { /* garde le repli */ }
  /* DÉCOUPAGE ÉQUILIBRÉ.
     Le remplissage glouton bourre la première ligne puis laisse ce qui reste
     tomber à la ligne — d'où le mot seul en bas (« …en 30 » / « jours »), qui
     donne une caption bancale et moins lisible. On garde le MÊME nombre de
     lignes (donc la même taille de texte, rien ne rétrécit) mais on cherche la
     largeur de ligne la plus petite qui tient encore en autant de lignes : les
     lignes s'égalisent d'elles-mêmes et le mot orphelin remonte. */
  const decouper = (largeur: number): string[] => {
    const out: string[] = [];
    let cur = "";
    words.forEach((w, i) => {
      const cand = cur ? cur + " " + w : w;
      if (estVis(cand) > largeur) { if (cur) out.push(cur); cur = w; }
      else cur = cand;
      if (paraEnd.has(i) && cur) { out.push(cur); cur = ""; }
    });
    if (cur) out.push(cur);
    return out;
  };
  /** Mise en page complète à une échelle de taille donnée (1 = taille demandée). */
  const misEnPage = (echelle: number): string[] => {
    const largeur = Math.max(8, Math.floor(availW / (unitW * echelle)));
    let l = decouper(largeur);
    if (l.length > 1) {
      const total = estVis(words.join(" "));
      for (let w = Math.ceil(total / l.length); w < largeur; w++) {
        const essai = decouper(w);
        if (essai.length === l.length) { l = essai; break; }
      }
    }
    return l;
  };

  let lines = misEnPage(1);
  // noWrap : seuls les retours à la ligne TAPÉS coupent les lignes (le texte
  // peut déborder du cadre : c'est voulu par l'auteur).
  if (c.noWrap) lines = rawText.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);

  /* AUTO-AJUSTEMENT — la borne côté moteur, pas la bonne volonté de Claude.
     Une caption sur trois lignes ou plus est illisible en short-form ; elle
     vient d'un texte trop long pour la taille demandée. Plutôt que d'espérer
     que le modèle s'en aperçoive sur les keyframes, on rabote la taille jusqu'à
     ce que ça tienne en deux lignes.
     Deux garde-fous :
       · −15 % MAXIMUM. Au-delà, on laisse tel quel : le texte est trop long, et
         c'est à Claude de le raccourcir, pas au moteur de le rendre minuscule.
       · on ne réduit QUE si ça fait vraiment gagner une ligne. Sinon la taille
         demandée est respectée à l'identique.
     Les captions à `spans` sont épargnées : leurs tailles sont posées portion
     par portion, donc explicitement voulues. */
  if (!hasSpans && !c.fixedSize && !c.noWrap && !hasBreaks && lines.length > 2) {
    for (const echelle of [0.95, 0.9, 0.85]) {
      const essai = misEnPage(echelle);
      if (essai.length <= 2) {
        fsz = Math.max(8, Math.round(fsz * echelle));
        if (c.strokeWidth == null) strokeW = Math.max(2, Math.round(fsz * 0.16));
        lineH = Math.round(fsz * lineMul);
        lines = essai;
        break;
      }
    }
  }
  // 5 lignes max quand le moteur coupe seul ; l'auteur qui met en page à la
  // main (retours tapés, zone étroite) garde toutes ses lignes.
  const used = lines.slice(0, hasBreaks || c.wrapWidth != null ? 40 : 5);
  const n = used.length;

  // Position : x/y en % prioritaires ; sinon top/center/bottom.
  const yPctDefault = c.position === "top" ? 12 : c.position === "center" ? 50 : 85;
  const yPct = clamp(num(c.y, yPctDefault), 4, 96);
  const xPct = clamp(num(c.x, 50), 4, 96);
  const anchorX = Math.round((W * xPct) / 100);
  const blockH = n * lineH;
  const centerY = Math.round((H * yPct) / 100);
  const firstBaseline = centerY - Math.round(blockH / 2) + fsz;

  const lsAttr = ls ? ` letter-spacing="${ls}px"` : "";
  // Italique/souligné au niveau de la caption (les spans gardent leur propre italique).
  const deco = `${c.italic ? ` font-style="italic"` : ""}${c.underline ? ` text-decoration="underline"` : ""}`;
  const textAttrs = `font-family="${textFamily}" font-weight="${weight}" font-size="${fsz}"${lsAttr}${deco}`;
  const emojiTextAttrs = `font-family="${EMOJI_TEXT_FALLBACK}" font-weight="${weight}" font-size="${fsz}"${lsAttr}`;
  // Emoji calé sur l'em-box (≈1.15em pour compenser le padding transparent des assets
  // et matcher la hauteur des majuscules), centré optiquement sur le texte.
  const emojiBox = Math.round(fsz * 1.15);
  const emojiPad = Math.round(fsz * 0.08);
  const emojiTop = Math.round(fsz * 0.36) + Math.round(emojiBox / 2); // baseline → haut image

  // Mise en page ligne par ligne : on mesure chaque run texte (police réelle) et
  // on réserve une case carrée par emoji, pour placer chaque élément au pixel.
  type Placed = { x: number; kind: "text" | "emoji-img" | "emoji-text"; s?: string; dataUri?: string; color?: string; attrs?: string; bold?: number; fill?: CaptionFill; lead?: number };
  const placedLines: Array<{ baseline: number; runs: Placed[]; width: number }> = [];
  type MeasuredRun = { adv: number; kind: "text" | "emoji-img" | "emoji-text"; s?: string; dataUri?: string; color?: string; attrs?: string; bold?: number; fill?: CaptionFill; lead?: number };
  const measuredLines: Array<{ measured: MeasuredRun[]; lineW: number }> = [];
  let maxLineW = 0;
  let wordIdx = 0;                       // compteur GLOBAL de mots (pour hlWord/karaoké)
  const spaceAdv = Math.round(fsz * 0.26);
  for (let i = 0; i < used.length; i++) {
    const runs = segmentRuns(used[i]);
    // 1er passage : largeur d'avance de chaque run.
    const measured: MeasuredRun[] = [];
    for (const r of runs) {
      if (r.t === "text") {
        if (perWord) {
          // Karaoké OU spans designés : on découpe le run en MOTS pour colorer /
          // habiller chacun individuellement. `wordIdx` (global) indexe à la fois
          // le mot actif du karaoké (hlWord) et le style de span correspondant.
          const wlist = r.s.trim().split(/\s+/).filter(Boolean);
          for (let wi = 0; wi < wlist.length; wi++) {
            const st = spanTextStyles[wordIdx];                 // undefined hors spans
            const isHl = hlWord >= 0 && wordIdx === hlWord;
            const col = isHl && hlColor ? hlColor : st?.color;  // karaoké prioritaire
            const attrs = st?.attrs;
            measured.push({ adv: await measureInk(sharp, wlist[wi], attrs || textAttrs, st?.fsz ?? fsz) + (wi < wlist.length - 1 ? spaceAdv : 0), kind: "text", s: wlist[wi], color: col, attrs, bold: st?.bold, fill: st?.fill });
            wordIdx++;
          }
        } else {
          measured.push({ adv: await measureInk(sharp, r.s, textAttrs, fsz), kind: "text", s: r.s });
        }
      } else {
        const dataUri = await emojiImage(r.g, emojiStyle);
        if (dataUri) measured.push({ adv: emojiBox + 2 * emojiPad, kind: "emoji-img", dataUri });
        else measured.push({ adv: await measureInk(sharp, r.g, emojiTextAttrs, fsz), kind: "emoji-text", s: r.g });
      }
    }
    // Emoji en BORD de ligne : la largeur s'arrête au dessin, pas à sa case
    // (sinon le fond a du vide d'un côté). `lead` décale l'image d'autant.
    const firstR = measured[0], lastR = measured[measured.length - 1];
    if (lastR?.kind === "emoji-img" && lastR.dataUri) {
      const ink = await emojiInk(sharp, lastR.dataUri);
      lastR.adv -= emojiPad + Math.round(emojiBox * ink.right);
    }
    if (firstR?.kind === "emoji-img" && firstR.dataUri) {
      const ink = await emojiInk(sharp, firstR.dataUri);
      const lead = emojiPad + Math.round(emojiBox * ink.left);
      firstR.adv -= lead;
      firstR.lead = lead;
    }
    const lineW = measured.reduce((m, r) => m + r.adv, 0);
    maxLineW = Math.max(maxLineW, lineW);
    measuredLines.push({ measured, lineW });
  }

  // 2e passage : positions absolues. L'ALIGNEMENT structure les lignes À
  // L'INTÉRIEUR du bloc (toutes collées à gauche / centrées / à droite) — le
  // bloc lui-même reste centré sur anchorX : le déplacer, c'est x/y, pas align.
  // (Sémantique CapCut ; sur une caption d'UNE ligne, rien ne change.)
  const blockLeft = anchorX - Math.round(maxLineW / 2);
  for (let i = 0; i < measuredLines.length; i++) {
    const { measured, lineW } = measuredLines[i];
    const baseline = firstBaseline + i * lineH;
    const startX = align === "start" ? blockLeft
      : align === "end" ? blockLeft + (maxLineW - lineW)
      : anchorX - Math.round(lineW / 2);
    const placed: Placed[] = [];
    let x = startX;
    for (const r of measured) {
      placed.push({ x, kind: r.kind, s: r.s, dataUri: r.dataUri, color: r.color, attrs: r.attrs, bold: r.bold, fill: r.fill, lead: r.lead });
      x += r.adv;
    }
    placedLines.push({ baseline, runs: placed, width: lineW });
  }

  // ── REMPLISSAGE DÉGRADÉ ──────────────────────────────────────────────────
  // Le dégradé traverse TOUT LE BLOC de texte (userSpaceOnUse), il n'est pas
  // répété lettre par lettre : c'est le rendu « métallique » gris→blanc des
  // réfs short-form, où le premier mot démarre sombre et le dernier finit clair.
  // Le contour et l'ombre restent UNIS (ils ne prennent pas le dégradé).
  const fillDefs: string[] = [];
  const blockX0 = placedLines.length ? Math.min(...placedLines.map((l) => l.runs[0]?.x ?? anchorX)) : anchorX;
  const blockX1 = placedLines.length ? Math.max(...placedLines.map((l) => (l.runs[0]?.x ?? anchorX) + l.width)) : anchorX;
  const blockY0 = firstBaseline - fsz;
  const blockY1 = firstBaseline + (n - 1) * lineH + Math.round(fsz * 0.25);
  /** Référence SVG (`url(#…)`) pour un remplissage, ou null si uni/absent. */
  const fillRefFor = (f: CaptionFill | undefined, key: string): string | null => {
    if (!f || f.type !== "gradient") return null;
    const cols = (f.colors ?? []).filter((x) => typeof x === "string").map((x) => hex(x, "#ffffff"));
    if (cols.length < 2) return null;
    const a = ((num(f.angle, 90) % 360) + 360) % 360;
    const rad = (a * Math.PI) / 180;
    const cx = (blockX0 + blockX1) / 2, cy = (blockY0 + blockY1) / 2;
    const bw = Math.max(1, blockX1 - blockX0), bh = Math.max(1, blockY1 - blockY0);
    // Demi-longueur projetée : le dégradé couvre exactement la boîte quel que soit l'angle.
    const half = (Math.abs(Math.cos(rad)) * bw + Math.abs(Math.sin(rad)) * bh) / 2;
    const dx = Math.cos(rad) * half, dy = Math.sin(rad) * half;
    const id = `cf_${key}`;
    const stops = cols.map((col, i) => {
      const pos = Array.isArray(f.stops) && Number.isFinite(f.stops[i])
        ? clamp(Number(f.stops[i]), 0, 1)
        : cols.length === 1 ? 0 : i / (cols.length - 1);
      return `<stop offset="${(pos * 100).toFixed(1)}%" stop-color="${col}"/>`;
    }).join("");
    fillDefs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${(cx - dx).toFixed(1)}" y1="${(cy - dy).toFixed(1)}" x2="${(cx + dx).toFixed(1)}" y2="${(cy + dy).toFixed(1)}">${stops}</linearGradient>`);
    return `url(#${id})`;
  };
  // Remplissage GLOBAL : `fill` prioritaire sur `color` (compat ascendante).
  const fillCache = new Map<string, string>();
  const globalFillRef = fillRefFor(c.fill, "g");
  const globalSolid = c.fill?.type === "solid" && typeof c.fill.color === "string" ? hex(c.fill.color, color) : null;

  // Éléments SVG : ombre (texte only), fond (box), traits/emplis, images emoji.
  const shadowEls: string[] = [];
  const mainEls: string[] = [];
  const pushText = (x: number, y: number, attrs: string, s: string, fill: string, bold = fauxBold) => {
    if (style === "outline" && !noStroke) {
      // Le contour englobe aussi l'épaississement, sinon il paraîtrait plus fin.
      mainEls.push(`<text x="${x}" y="${y}" ${attrs} fill="${strokeColor}" stroke="${strokeColor}" stroke-width="${(strokeW + bold).toFixed(2)}" stroke-linejoin="round">${esc(s)}</text>`);
    }
    const boldAttr = bold > 0.2 ? ` stroke="${fill}" stroke-width="${bold.toFixed(2)}" stroke-linejoin="round"` : "";
    mainEls.push(`<text x="${x}" y="${y}" ${attrs} fill="${fill}"${boldAttr}>${esc(s)}</text>`);
  };
  for (const ln of placedLines) {
    for (const r of ln.runs) {
      if (r.kind === "emoji-img") {
        mainEls.push(`<image x="${r.x + emojiPad - (r.lead ?? 0)}" y="${ln.baseline - emojiTop}" width="${emojiBox}" height="${emojiBox}" xlink:href="${r.dataUri}"/>`);
      } else {
        const attrs = r.attrs || (r.kind === "emoji-text" ? emojiTextAttrs : textAttrs); // r.attrs = police du span
        shadowEls.push(`<text x="${r.x}" y="${ln.baseline}" ${attrs} fill="#000">${esc(r.s!)}</text>`);
        // Priorité : dégradé du span > dégradé global > couleur du mot (karaoké/span)
        // > `fill.solid` > couleur globale. Une seule def SVG par spécification.
        const runFill = r.fill ? (fillCache.get(JSON.stringify(r.fill)) ?? (() => {
          const ref = fillRefFor(r.fill, `s${fillCache.size}`);
          fillCache.set(JSON.stringify(r.fill), ref ?? "");
          return ref ?? "";
        })()) : "";
        const paint = runFill || globalFillRef || r.color || globalSolid || color;
        pushText(r.x, ln.baseline, attrs, r.s!, paint, r.bold ?? fauxBold);
      }
    }
  }

  // Ombre portée (distincte du contour) : copie décalée + floutée derrière.
  let defs = "", shadowGroup = "";
  if (typeof c.shadowColor === "string" && c.shadowColor.toLowerCase() !== "none" && shadowEls.length) {
    const shColor = hex(c.shadowColor, "#000000");
    const shBlur = clamp(num(c.shadowBlur, Math.round(fsz * 0.06)), 0, fsz);
    const shOff = clamp(num(c.shadowOffset, Math.round(fsz * 0.06)), -fsz, fsz);
    defs = `<defs><filter id="sh" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${shBlur}"/></filter></defs>`;
    const els = shadowEls.map((t) => t.replace('fill="#000"', `fill="${shColor}"`)).join("");
    shadowGroup = `<g transform="translate(${shOff},${shOff})" filter="url(#sh)">${els}</g>`;
  }

  // Néon (glow) : cœur clair (le texte) entouré d'un halo saturé = PLUSIEURS couches
  // de flou de rayons croissants dans la même teinte, empilées DERRIÈRE le texte.
  let glowDefs = "", glowGroup = "";
  const glow = c.glow && typeof c.glow.color === "string"
    ? { color: hex(c.glow.color, "#00e5ff"), intensity: clamp(num(c.glow.intensity, 1), 0.2, 3) } : null;
  if (glow) {
    const r1 = (fsz * 0.03 * glow.intensity).toFixed(2), r2 = (fsz * 0.07 * glow.intensity).toFixed(2), r3 = (fsz * 0.15 * glow.intensity).toFixed(2);
    glowDefs = `<defs><filter id="glow" x="-70%" y="-70%" width="240%" height="240%"><feGaussianBlur stdDeviation="${r1}" result="g1"/><feGaussianBlur stdDeviation="${r2}" result="g2"/><feGaussianBlur stdDeviation="${r3}" result="g3"/><feMerge><feMergeNode in="g3"/><feMergeNode in="g2"/><feMergeNode in="g2"/><feMergeNode in="g1"/><feMergeNode in="g1"/></feMerge></filter></defs>`;
    const gtxt = placedLines.flatMap((ln) => ln.runs.filter((r) => r.kind !== "emoji-img").map((r) =>
      `<text x="${r.x}" y="${ln.baseline}" ${r.attrs || (r.kind === "emoji-text" ? emojiTextAttrs : textAttrs)} fill="${glow.color}">${esc(r.s!)}</text>`)).join("");
    // 2 passes du même halo → néon plus dense (les couches se cumulent).
    glowGroup = `<g filter="url(#glow)">${gtxt}</g><g filter="url(#glow)">${gtxt}</g>`;
  }

  let bgRect = "";
  if (style === "box") {
    const vm = await fontVMetrics(sharp, textAttrs, fsz);
    // Haut RÉEL d'une ligne : capitales, mais accents (É, À) et emojis
    // montent plus haut → le fond s'élargit vers le haut pour ces lignes-là.
    const lineTop = (ln: { runs: Placed[] } | undefined) => {
      if (!ln) return vm.cap;
      let t = vm.cap;
      for (const r of ln.runs) {
        if (r.kind === "emoji-img") t = Math.max(t, emojiTop);
        else if (r.s && /[À-ÖØ-ÞĀ-ſ]/.test(r.s)) t = Math.max(t, vm.acc);
      }
      return t;
    };
    // Padding (px @1080). Défauts = ancien rendu implicite (fsz*0.4 / fsz*0.25) → les
    // captions box existantes ne bougent pas ; sticker = padding plus large.
    const px1080 = (v: number) => Math.round((v * refW) / 1080);
    const padX = c.paddingX != null ? px1080(c.paddingX) : c.padding != null ? px1080(c.padding) : Math.round(fsz * (sticker ? 0.7 : 0.4));
    const padY = c.paddingY != null ? px1080(c.paddingY) : c.padding != null ? px1080(c.padding) : Math.round(fsz * (sticker ? 0.45 : 0.25));
    const extraX = padX - Math.round(fsz * 0.4), extraY = padY - Math.round(fsz * 0.25);
    // Taille MINIMALE imposée (masquage d'un texte d'origine) : la boîte
    // grandit symétriquement autour du texte, jamais au-delà de 96 % du cadre.
    const minW = c.minBoxWidth != null ? px1080(num(c.minBoxWidth, 0)) : 0;
    const minH = c.minBoxHeight != null ? px1080(num(c.minBoxHeight, 0)) : 0;
    const natW = Math.max(minW, maxLineW + fsz * 0.8 + 2 * extraX);
    // noWrap : la boîte suit le texte, même au-delà du cadre (pas de plafond).
    const boxW = Math.round(c.noWrap ? natW : Math.min(W * 0.96, natW));
    // Le bloc est toujours centré sur anchorX (l'alignement ne joue QUE sur les
    // lignes à l'intérieur) → la boîte de fond aussi.
    const boxX = c.noWrap ? anchorX - Math.round(boxW / 2) : clamp(anchorX - Math.round(boxW / 2), 6, W - boxW - 6);
    // Hauteur = des CAPITALES de la 1re ligne à la ligne de base de la dernière,
    // + la même marge en haut et en bas (padY) → fond centré sur ce qu'on voit.
    // Les jambages (g, p, q) restent dans la marge basse (jamais coupés).
    const inkTop = firstBaseline - lineTop(placedLines[0]);
    const lastBase = firstBaseline + (n - 1) * lineH;
    const padBot = Math.max(padY, Math.round(vm.desc + fsz * 0.06));
    const natH = Math.round(lastBase - inkTop + padY + padBot);
    const boxH = Math.max(natH, minH);
    const boxY = Math.round(inkTop - padY - (boxH - natH) / 2);
    // Rayon des coins (px @1080). Défaut 16 ; sticker ≈ fsz*0.5 (très arrondi). Borné à la demi-boîte.
    const rx0 = c.borderRadius != null ? px1080(c.borderRadius) : sticker ? Math.round(fsz * 0.5) : 16;
    const rx = Math.max(0, Math.min(rx0, Math.floor(boxH / 2), Math.floor(boxW / 2)));
    if (c.boxShape === "lines" && placedLines.length) {
      // Un fond PAR LIGNE, à la largeur de la ligne (le texte natif
      // d'Instagram / TikTok). Les bandes se touchent : chaque frontière est
      // à mi-chemin entre deux lignes, la première et la dernière débordent
      // de padY. Une seule teinte, opacité appliquée au groupe (pas de
      // surépaisseur là où deux bandes se chevauchent d'un pixel).
      // Frontière entre deux lignes : à mi-chemin entre la ligne de base de
      // l'une et le haut des capitales de la suivante.
      const gap = (i: number) => Math.round((placedLines[i].baseline + placedLines[i + 1].baseline - lineTop(placedLines[i + 1])) / 2);
      const padBotL = Math.max(padY, Math.round(vm.desc + fsz * 0.06));
      const rects = placedLines.map((ln, i) => {
        const x0 = (ln.runs[0]?.x ?? anchorX - ln.width / 2) - padX;
        const w = Math.round(ln.width + 2 * padX);
        const top = i === 0 ? ln.baseline - lineTop(ln) - padY : gap(i - 1);
        const bot = i === placedLines.length - 1 ? ln.baseline + padBotL : gap(i) + 1;
        const h = Math.max(1, bot - top);
        const r = Math.max(0, Math.min(rx0, Math.floor(h / 2), Math.floor(w / 2)));
        return `<rect x="${Math.round(x0)}" y="${Math.round(top)}" width="${w}" height="${Math.round(h)}" rx="${r}" fill="${boxColor}"/>`;
      });
      bgRect = `<g opacity="${boxOpacity.toFixed(3)}">${rects.join("")}</g>`;
    } else {
      bgRect = `<rect x="${boxX}" y="${boxY}" width="${boxW}" height="${boxH}" rx="${rx}" fill="${boxColor}" fill-opacity="${boxOpacity.toFixed(3)}"/>`;
    }
  }

  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink">${defs}${glowDefs}${fillDefs.length ? `<defs>${fillDefs.join("")}</defs>` : ""}${bgRect}${glowGroup}${shadowGroup}${mainEls.join("")}</svg>`;
  await fs.writeFile(outPath, await sharp(Buffer.from(svg)).png().toBuffer());
}

/** Extrait ~5 keyframes du rendu (data URI JPEG) → le monteur VOIT son résultat.
 *  Robuste : vérifie le fichier source (existe + non vide), seek PRÉCIS (-ss après
 *  -i), et logge le stderr ffmpeg + ignore les frames vides (échec jamais silencieux). */
async function extractKeyframes(videoPath: string, durationSec: number, dir: string, count = 5): Promise<OutKeyframe[]> {
  // 1) Le fichier de sortie doit exister ET avoir une taille (évite l'extraction
  //    avant fin d'écriture, ou sur un fichier absent/tronqué).
  try {
    const st = await fs.stat(videoPath);
    if (!st.size) { console.warn("[ai-editor/keyframes] fichier vide:", videoPath); return []; }
  } catch {
    console.warn("[ai-editor/keyframes] fichier introuvable:", videoPath);
    return [];
  }

  const out: OutKeyframe[] = [];
  const total = durationSec > 0 ? durationSec : 1;
  for (let i = 0; i < count; i++) {
    const t = Math.max(0.05, (total * (i + 0.5)) / count);
    const p = path.join(dir, `okf_${i}.jpg`);
    // -ss APRÈS -i = seek précis. scale 360 + q6 = images légères (~10 Ko) pour ne
    // pas dépasser le budget de réponse du client MCP (sinon il vide les blocs image).
    const { code, stderr } = await runFFmpeg(
      // -ss AVANT -i = seek RAPIDE (sans décoder depuis le début) : en seek précis
      // sur une variante longue/lourde, une seule vignette dépassait les 20 s et
      // l'exception JETAIT une variante pourtant rendue. Précision suffisante ici
      // (on veut une vignette de contrôle, pas une frame au 1/100e).
      // format=yuv420p : les sources 10-bit/HDR (iPhone HLG…) sortent du scale en
      // yuv420p10le que mjpeg refuse → conversion 8-bit explicite avant l'encodeur.
      ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(2), "-i", videoPath, "-frames:v", "1", "-vf", "scale=360:-2,format=yuv420p", "-q:v", "6", "-y", p],
      60_000,
    );
    if (code !== 0) { console.warn(`[ai-editor/keyframes] ffmpeg échec t=${t.toFixed(2)} code=${code}: ${stderr.slice(-160)}`); continue; }
    try {
      const b = await fs.readFile(p);
      await fs.unlink(p).catch(() => {});
      if (b.length > 100 && b[0] === 0xff && b[1] === 0xd8) {
        out.push({ t: Math.round(t * 100) / 100, dataUri: `data:image/jpeg;base64,${b.toString("base64")}` });
      } else {
        console.warn(`[ai-editor/keyframes] frame vide/invalide t=${t.toFixed(2)} (${b.length} o)`);
      }
    } catch (e) {
      console.warn(`[ai-editor/keyframes] lecture échouée t=${t.toFixed(2)}:`, (e as Error)?.message);
    }
  }
  if (!out.length) console.warn("[ai-editor/keyframes] 0 frame extraite de", videoPath, "durée", total);
  return out;
}

/** Normalise le nom de mouvement (accepte kebab et camelCase). */
function normMotion(m: unknown): SegMotion {
  const s = String(m ?? "none").replace(/-/g, "").toLowerCase();
  if (s === "zoomin") return "zoomIn";
  if (s === "zoomout") return "zoomOut";
  if (s === "panleft") return "panLeft";
  if (s === "panright") return "panRight";
  if (s === "handheld") return "handheld";
  return "none";
}

/** Préfixe de RECADRAGE (chantier 2), appliqué à la SOURCE avant fit/motion :
 *  flip → rotate → punch-in (scale + offset). Renvoie "" (aucun recadrage) ou une
 *  chaîne de filtres terminée par ",". Se compose avec motion (qui vient après). */
function spatialPrefix(seg: EditSegment, bg: string): string {
  const parts: string[] = [];
  if (seg.flipH) parts.push("hflip");
  if (seg.flipV) parts.push("vflip");
  const rot = num(seg.rotate, 0);
  if (Math.abs(rot) > 0.05) parts.push(`rotate=${(rot * Math.PI / 180).toFixed(5)}:fillcolor=${bg}`);
  const scale = clamp(num(seg.scale, 1), 1, 3);
  if (scale > 1.001) {
    const ox = clamp(num(seg.offsetX, 0), -50, 50) / 100;
    const oy = clamp(num(seg.offsetY, 0), -50, 50) / 100;
    const s = scale.toFixed(4);
    // crop d'une sous-fenêtre iw/s × ih/s, centrée puis décalée par offset (% de la marge).
    parts.push(`crop=iw/${s}:ih/${s}:(iw-iw/${s})*(0.5+${ox.toFixed(4)}):(ih-ih/${s})*(0.5+${oy.toFixed(4)})`);
  }
  return parts.length ? parts.join(",") + "," : "";
}

/** Filtre vidéo d'un segment IMAGE (recadrage + cadrage + éventuel mouvement Ken Burns). */
function imageVideoFilter(i: number, si: number, W: number, H: number, fps: number, bg: string, dur: number, motion: SegMotion, intensity: number, fit: SegFit, pre = ""): string {
  if (motion === "handheld") {
    // Tremblement procédural (sommes de sinus lissées) sur image bouclée -t dur.
    // Casse l'effet diaporama de façon naturelle (mieux qu'un zoom sur une fixe).
    const amp = 0.012 * intensity; // ~1.2% de la dimension à intensité 1
    const jx = `${(W * amp).toFixed(2)}*(sin(2*PI*1.7*t)+0.6*sin(2*PI*3.3*t+1.1))`;
    const jy = `${(H * amp).toFixed(2)}*(sin(2*PI*2.1*t+0.5)+0.6*sin(2*PI*4.3*t))`;
    const UW = Math.round(W * 1.12), UH = Math.round(H * 1.12);
    return `[${i}:v]${pre}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},` +
      `crop=${W}:${H}:x='(iw-ow)/2+${jx}':y='(ih-oh)/2+${jy}',setsar=1,fps=${fps},format=yuv420p[v${si}]`;
  }
  if (motion !== "none") {
    // NB : l'entrée est UNE seule image (pas de -loop) → zoompan la déploie en
    // `frames` images. Upscale modéré (1,3×) = netteté au zoom sans exploser le CPU.
    const frames = Math.max(1, Math.round(dur * fps)); // 1 frame possible : même longueur que l'audio du plan
    const UW = Math.round(W * 1.3), UH = Math.round(H * 1.3);
    const zMaxNum = 1 + 0.25 * intensity;
    const zMax = zMaxNum.toFixed(3);
    // step RELATIF à la durée : le zoom couvre TOUT le plan (atteint zMax à la
    // dernière frame), quelle que soit sa longueur. Avant : step fixe → sur un
    // plan court le zoom bougeait d'à peine 1-2% (invisible).
    const step = ((zMaxNum - 1) / frames).toFixed(6);
    let zoom = "1", x = "iw/2-(iw/zoom/2)", y = "ih/2-(ih/zoom/2)";
    if (motion === "zoomIn") zoom = `min(1.0+${step}*on,${zMax})`;
    else if (motion === "zoomOut") zoom = `max(${zMax}-${step}*on,1.0)`;
    else { // pan → zoom constant + translation horizontale
      const z = (1 + 0.15 * intensity).toFixed(3);
      zoom = z;
      x = motion === "panRight" ? `(iw-iw/zoom)*on/${frames}` : `(iw-iw/zoom)*(1-on/${frames})`;
    }
    return `[${i}:v]${pre}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},` +
      `zoompan=z='${zoom}':x='${x}':y='${y}':d=${frames}:s=${W}x${H}:fps=${fps},setsar=1,format=yuv420p[v${si}]`;
  }
  if (fit === "cover") {
    return `[${i}:v]${pre}scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${fps},format=yuv420p[v${si}]`;
  }
  if (fit === "blurFill") {
    return `[${i}:v]${pre}split=2[b${si}][f${si}];` +
      `[b${si}]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=42[bb${i}];` +
      `[f${si}]scale=${W}:${H}:force_original_aspect_ratio=decrease[ff${i}];` +
      `[bb${i}][ff${i}]overlay=x=(main_w-overlay_w)/2:y=(main_h-overlay_h)/2,setsar=1,fps=${fps},format=yuv420p[v${si}]`;
  }
  // contain (défaut)
  return `[${i}:v]${pre}scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${si}]`;
}

/* MOTION sur un flux VIDÉO déjà en WxH ([in] crocheté) → [out]. Étend le mouvement
   (zoom/pan/handheld) aux rushes vidéo, pas seulement aux images. Zoom = zoompan d=1
   (avance image par image, vérifié : pas de freeze) ; pan = crop translaté ; handheld
   = crop tremblé. Se compose avec le punch-in scale/offset déjà baked dans [in]. */
function videoMotionFilter(inLabel: string, out: string, W: number, H: number, fps: number, motion: SegMotion, intensity: number, durSec: number): string {
  if (motion === "handheld") {
    const amp = 0.012 * intensity;
    const jx = `${(W * amp).toFixed(2)}*(sin(2*PI*1.7*t)+0.6*sin(2*PI*3.3*t+1.1))`;
    const jy = `${(H * amp).toFixed(2)}*(sin(2*PI*2.1*t+0.5)+0.6*sin(2*PI*4.3*t))`;
    const UW = Math.round(W * 1.12 / 2) * 2, UH = Math.round(H * 1.12 / 2) * 2;
    return `${inLabel}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},crop=${W}:${H}:x='(iw-ow)/2+${jx}':y='(ih-oh)/2+${jy}',setsar=1,fps=${fps},format=yuv420p${out}`;
  }
  if (motion === "panLeft" || motion === "panRight") {
    const UW = Math.round(W * 1.15 / 2) * 2, UH = Math.round(H * 1.15 / 2) * 2;
    const d = Math.max(0.1, durSec).toFixed(3);
    const xe = motion === "panRight" ? `(iw-ow)*t/${d}` : `(iw-ow)*(1-t/${d})`;
    return `${inLabel}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},crop=${W}:${H}:x='clip(${xe},0,iw-ow)':y='(ih-oh)/2',setsar=1,fps=${fps},format=yuv420p${out}`;
  }
  // zoomIn / zoomOut → zoompan d=1 sur la vidéo.
  const UW = Math.round(W * 1.3 / 2) * 2, UH = Math.round(H * 1.3 / 2) * 2;
  const zMaxNum = 1 + 0.25 * intensity;
  const zMax = zMaxNum.toFixed(3);
  // step RELATIF à la durée (zoompan d=1 → `on` compte les frames du plan) : le
  // zoom couvre tout le plan et atteint zMax à la fin, même sur un plan court.
  const durFrames = Math.max(1, Math.round(Math.max(0.1, durSec) * fps));
  const step = ((zMaxNum - 1) / durFrames).toFixed(6);
  const z = motion === "zoomIn" ? `min(1.0+${step}*on,${zMax})` : `max(${zMax}-${step}*on,1.0)`;
  return `${inLabel}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${fps},setsar=1,format=yuv420p${out}`;
}

/* FLOU / PIXELISATION de zones (masquage visage/pseudo/logo). Sur [in] WxH → [out].
   rect ou ellipse (masque alpha adouci via geq) ; blur (gblur) ou pixelate (scale
   neighbor). Fenêtre par région (enable), t 0-based dans le plan. */
function blurRegionFilters(inLabel: string, i: number, W: number, H: number, regions: BlurRegion[]): { chain: string[]; out: string } {
  const chain: string[] = [];
  let cur = inLabel, k = 0;
  for (const r of regions.slice(0, 8)) {
    let rw = Math.max(8, Math.round(clamp(num(r.width, 20), 1, 100) / 100 * W / 2) * 2);
    let rh = Math.max(8, Math.round(clamp(num(r.height, 20), 1, 100) / 100 * H / 2) * 2);
    let rx = Math.round(clamp(num(r.x, 40), 0, 100) / 100 * W);
    let ry = Math.round(clamp(num(r.y, 40), 0, 100) / 100 * H);
    rw = Math.min(rw, W); rh = Math.min(rh, H);
    rx = Math.max(0, Math.min(rx, W - rw)); ry = Math.max(0, Math.min(ry, H - rh)); // dans le cadre
    const inten = clamp(num(r.intensity, 0.8), 0, 1);
    const st = num(r.startSec, 0), en = num(r.endSec, 1e9);
    const A = `[bra${i}_${k}]`, B = `[brb${i}_${k}]`, R = `[brr${i}_${k}]`, O = `[bro${i}_${k}]`;
    let eff: string;
    if (r.mode === "pixelate") {
      const cells = Math.max(3, Math.round(20 - inten * 16)); // + intense = + gros pixels
      const dw = Math.max(2, Math.round(rw / cells)), dh = Math.max(2, Math.round(rh / cells));
      eff = `scale=${dw}:${dh}:flags=neighbor,scale=${rw}:${rh}:flags=neighbor`;
    } else {
      eff = `gblur=sigma=${(6 + inten * 40).toFixed(1)}`;
    }
    chain.push(`${cur}split=2${A}${B}`);
    let reg = `${B}crop=${rw}:${rh}:${rx}:${ry},${eff}`;
    if (r.shape === "ellipse") {
      // masque alpha ellipse à bords adoucis (d>1 = dehors → transparent).
      const cx = (rw / 2).toFixed(1), cy = (rh / 2).toFixed(1), ax = (rw / 2).toFixed(1), by = (rh / 2).toFixed(1);
      reg += `,format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='255*clip((1-sqrt(pow((X-${cx})/${ax},2)+pow((Y-${cy})/${by},2)))/0.15,0,1)'`;
    }
    chain.push(`${reg}${R}`);
    chain.push(`${A}${R}overlay=${rx}:${ry}:enable='between(t,${st.toFixed(2)},${en.toFixed(2)})'${O}`);
    cur = O; k++;
  }
  return { chain, out: cur };
}

/* SECOUSSES ponctuelles (beats/drops) : sommes de sinus AMORTIES, chacune active
   dans sa fenêtre → distinct du handheld (continu). Sur [in] WxH → [out]. "" si aucune. */
function shakeFilter(inLabel: string, out: string, W: number, H: number, fps: number, kicks: ShakeKick[]): string | null {
  const valid = kicks.filter((k) => Number.isFinite(Number(k?.t))).slice(0, 12);
  if (!valid.length) return null;
  const termsX: string[] = [], termsY: string[] = [];
  for (const k of valid) {
    const t0 = Math.max(0, num(k.t, 0)).toFixed(3);
    const dur = clamp(num(k.duration, 0.18), 0.05, 1);
    const t1 = (Number(t0) + dur).toFixed(3);
    const amp = clamp(num(k.intensity, 0.6), 0, 1);
    const ax = (amp * 0.045 * W).toFixed(2), ay = (amp * 0.045 * H).toFixed(2);
    termsX.push(`if(between(t,${t0},${t1}),${ax}*sin(2*PI*14*(t-${t0}))*exp(-9*(t-${t0})),0)`);
    termsY.push(`if(between(t,${t0},${t1}),${ay}*sin(2*PI*16*(t-${t0})+0.7)*exp(-9*(t-${t0})),0)`);
  }
  const UW = Math.round(W * 1.08 / 2) * 2, UH = Math.round(H * 1.08 / 2) * 2;
  return `${inLabel}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},` +
    `crop=${W}:${H}:x='(iw-ow)/2+${termsX.join("+")}':y='(ih-oh)/2+${termsY.join("+")}',setsar=1,fps=${fps},format=yuv420p${out}`;
}

/* ZOOM PUNCH ponctuel (l'accroche short-form la plus utilisée) : bump de zoom
   sin(0→1→0) sur la fenêtre. Via ZOOMPAN d=1 (comme le motion zoom éprouvé) — PAS
   via crop, dont w/h ne sont évalués qu'une fois (pas d'animation). Source
   upscalée par `amount` → net au pic. z reste ≥ 1 (aucun pixel manquant).
   Sur [in] WxH → [out]. null si invalide. */
function zoomPunchFilter(inLabel: string, out: string, W: number, H: number, fps: number, p: ZoomPunch): string | null {
  const at = num(p.at, -1);
  if (!(at >= 0)) return null;
  const dur = clamp(num(p.duration, 0.2), 0.05, 0.6);
  const amount = clamp(num(p.amount, 1.4), 1.05, 2.5);
  const atF = Math.round(at * fps);
  const durF = Math.max(1, Math.round(dur * fps));
  const am3 = amount.toFixed(4);
  const inWin = `between(on,${atF},${atF + durF})`;
  const bump = `sin(PI*(on-${atF})/${durF})`;       // 0 → 1 → 0 sur la fenêtre (frames)
  // in : base 1, punch VERS amount.  out : base amount (plan zoomé), RECULE vers 1 sur le beat.
  const z = p.direction === "out"
    ? `if(${inWin},${am3}-(${am3}-1)*${bump},${am3})`
    : `if(${inWin},1+(${am3}-1)*${bump},1)`;
  const up = Math.min(2.6, amount);
  const UW = Math.round(W * up / 2) * 2, UH = Math.round(H * up / 2) * 2;
  let chain = `${inLabel}scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},` +
    `zoompan=z='${z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=${W}x${H}:fps=${fps},setsar=1,format=yuv420p`;
  const blur = clamp(num(p.blur, 0), 0, 1);
  if (blur > 0.01) chain += `,gblur=sigma=${(blur * 12).toFixed(1)}:enable='between(t,${at.toFixed(3)},${(at + dur).toFixed(3)})'`;
  return `${chain}${out}`;
}

/* RAFALE GLITCH sur l'ouverture du plan (transition "glitch") : décalage canaux
   R/B (rgbashift) + bruit numérique, sur la fenêtre [0,dur]. Sur [in] WxH → [out]. */
function glitchBurstFilter(inLabel: string, out: string, intensity: number, dur: number): string {
  const sh = Math.round(6 + clamp(intensity, 0, 1) * 20);
  const nz = Math.round(18 + clamp(intensity, 0, 1) * 42);
  const win = `between(t,0,${clamp(dur, 0.05, 1).toFixed(3)})`;
  return `${inLabel}rgbashift=rh=${sh}:bh=${-sh}:enable='${win}',noise=alls=${nz}:allf=t:enable='${win}',format=yuv420p${out}`;
}

/** Chaîne de colorimétrie globale (eq + grain + vignette). "" si neutre.
 *  BORNES DE SOBRIÉTÉ : le modèle a tendance à sur-doser (saturation 1.6, etc.)
 *  → on plafonne aux plages « impossibles à rater » : saturation ≤ 1.3 (mais 0
 *  permis : le N&B est un style légitime, ex. freeze noir & blanc), contraste
 *  [0.7, 1.35], luminosité ±0.3, température ±0.5. L'abus devient physiquement
 *  impossible quel que soit ce que le plan demande. */
function gradeChain(g?: ColorGrade): string {
  if (!g) return "";
  const parts: string[] = [];
  const sat = num(g.saturation, 1), con = num(g.contrast, 1), bri = num(g.brightness, 0);
  if (sat !== 1 || con !== 1 || bri !== 0) {
    parts.push(`eq=saturation=${clamp(sat, 0, 1.3).toFixed(3)}:contrast=${clamp(con, 0.7, 1.35).toFixed(3)}:brightness=${clamp(bri, -0.3, 0.3).toFixed(3)}`);
  }
  const temp = clamp(num(g.temperature, 0), -0.5, 0.5);
  if (temp !== 0) {
    // Teinte chaud/froid : +chaud = plus de rouge / moins de bleu (colorbalance).
    parts.push(`colorbalance=rm=${(temp * 0.25).toFixed(3)}:bm=${(-temp * 0.25).toFixed(3)}:rs=${(temp * 0.15).toFixed(3)}:bs=${(-temp * 0.15).toFixed(3)}`);
  }
  const grain = num(g.grain, 0);
  if (grain > 0) parts.push(`noise=alls=${Math.round(clamp(grain, 0, 1) * 40)}:allf=t+u`);
  if (g.vignette) parts.push(`vignette=PI/4`);
  return parts.join(",");
}

/** Décompose un facteur de vitesse en étages atempo valides ([0.5, 2] chacun). */
function atempoStages(f: number): number[] {
  const stages: number[] = [];
  let r = f;
  while (r > 2.0 + 1e-6) { stages.push(2.0); r /= 2.0; }
  while (r < 0.5 - 1e-6) { stages.push(0.5); r /= 0.5; }
  stages.push(Math.round(r * 1000) / 1000);
  return stages;
}

/* ── Vitesse (chantier 1) : pré-rend un plan VIDÉO avec ses effets temporels
   (freeze → retime speed/rampe → reverse), dans un fichier intermédiaire dont on
   PROBE la durée finale (pas de calcul analytique fragile). Renvoie null si le plan
   n'a aucun effet (→ chemin normal). Ordre fixe : gel, puis vitesse/rampe, puis
   inversion. Audio : suit la vitesse (atempo, pitch modifié), silence pendant le
   gel, inversé si reverse ; rampe → atempo moyen. */
async function timeEffectClip(
  abs: string, start: number, segLen: number, seg: EditSegment, dir: string, idx: number, fps: number,
  W = 1080, H = 1920,
): Promise<{ path: string; durationSec: number; hasAudio: boolean } | null> {
  const spd = clamp(num(seg.speed, 1), 0.25, 4);
  const rev = !!seg.reverse;
  const rampRaw = seg.speedRamp;
  const ramp = rampRaw && Number.isFinite(Number(rampRaw.from)) && Number.isFinite(Number(rampRaw.to))
    ? { from: clamp(num(rampRaw.from, 1), 0.25, 4), to: clamp(num(rampRaw.to, 1), 0.25, 4) } : null;
  const rampActive = !!ramp && Math.abs(ramp.from - ramp.to) > 0.01;
  const fzLocal = seg.freezeAt != null ? num(seg.freezeAt, -1) - start : -1;
  const fzDur = clamp(num(seg.freezeDuration, 0), 0, 10);
  const hasFreeze = fzLocal > 0.02 && fzLocal < segLen - 0.02 && fzDur > 0.02;
  const hasSpeed = Math.abs(spd - 1) > 0.001;
  if (!rev && !rampActive && !hasFreeze && !hasSpeed) return null;

  const { hasAudio } = await probeAV(abs);
  const vf: string[] = [], af: string[] = [];
  let vL = "0:v", aL = "0:a";
  const L = (p: string) => `${p}${idx}`;
  let curDur = segLen;

  if (hasFreeze) {
    const fg = gradeChain(seg.freezeGrade);
    if (fg) {
      // Gel AVEC colorimétrie propre (ex. le freeze passe en N&B) : 3 parties, on grade
      // uniquement la tenue → pas besoin de couper le plan en deux côté monteur.
      vf.push(`[${vL}]split=3[${L("fp0")}][${L("fp1")}][${L("fp2")}]`);
      vf.push(`[${L("fp0")}]trim=0:${fzLocal.toFixed(3)},setpts=PTS-STARTPTS[${L("vfa")}]`);
      vf.push(`[${L("fp1")}]trim=start=${fzLocal.toFixed(3)}:end=${(fzLocal + 0.06).toFixed(3)},setpts=PTS-STARTPTS,loop=loop=-1:size=1:start=0,trim=0:${fzDur.toFixed(3)},setpts=N/${fps}/TB,${fg}[${L("vfh")}]`);
      vf.push(`[${L("fp2")}]trim=start=${fzLocal.toFixed(3)},setpts=PTS-STARTPTS[${L("vfb")}]`);
      vf.push(`[${L("vfa")}][${L("vfh")}][${L("vfb")}]concat=n=3:v=1:a=0[${L("vf")}]`);
    } else {
      vf.push(`[${vL}]trim=0:${fzLocal.toFixed(3)},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${fzDur.toFixed(3)}[${L("vfa")}]`);
      vf.push(`[${vL}]trim=start=${fzLocal.toFixed(3)},setpts=PTS-STARTPTS[${L("vfb")}]`);
      vf.push(`[${L("vfa")}][${L("vfb")}]concat=n=2:v=1:a=0[${L("vf")}]`);
    }
    vL = L("vf");
    if (hasAudio) {
      // COUTURES : micro-fondu 8 ms aux deux jointures parole↔silence du freeze
      // (atrim coupe l'onde à vif → clic). Fade-out en fin de partie A, fade-in
      // en tête de partie B ; le silence inséré n'a pas besoin de fondu.
      const fzF = 0.008, fzFoSt = Math.max(0, fzLocal - fzF);
      af.push(`[${aL}]atrim=0:${fzLocal.toFixed(3)},afade=t=out:st=${fzFoSt.toFixed(4)}:d=${fzF},asetpts=N/SR/TB[${L("afa")}]`);
      af.push(`anullsrc=r=44100:cl=stereo,atrim=0:${fzDur.toFixed(3)},asetpts=N/SR/TB[${L("afs")}]`);
      af.push(`[${aL}]atrim=start=${fzLocal.toFixed(3)},asetpts=N/SR/TB,afade=t=in:st=0:d=${fzF}[${L("afb")}]`);
      af.push(`[${L("afa")}][${L("afs")}][${L("afb")}]concat=n=3:v=0:a=1[${L("af")}]`);
      aL = L("af");
    }
    curDur += fzDur;
  }

  if (rampActive && ramp) {
    const f = ramp.from, t = ramp.to, K = t - f, D = curDur;
    // setpts logarithmique : out(T) = (D/K)·ln((f + K·T/D)/f) — rampe de vitesse linéaire.
    vf.push(`[${vL}]setpts='(${D.toFixed(3)}/(${K.toFixed(4)}))*log((${f.toFixed(3)}+(${K.toFixed(4)})*T/${D.toFixed(3)})/${f.toFixed(3)})/TB'[${L("vr")}]`);
    vL = L("vr");
    if (hasAudio) { const avg = clamp((f + t) / 2, 0.25, 4); af.push(`[${aL}]${atempoStages(avg).map((s) => `atempo=${s}`).join(",")}[${L("ar")}]`); aL = L("ar"); }
  } else if (hasSpeed) {
    vf.push(`[${vL}]setpts=PTS/${spd.toFixed(4)}[${L("vs")}]`);
    vL = L("vs");
    if (hasAudio) { af.push(`[${aL}]${atempoStages(spd).map((s) => `atempo=${s}`).join(",")}[${L("as")}]`); aL = L("as"); }
  }

  if (rev) {
    vf.push(`[${vL}]reverse[${L("vv")}]`); vL = L("vv");
    if (hasAudio) { af.push(`[${aL}]areverse[${L("aa")}]`); aL = L("aa"); }
  }

  // Normalise le débit d'images APRÈS setpts/reverse/rampe : sans ça, un speed
  // non entier (ex. 1.12 → 30/1.12 fps fractionnaire) laisse un flux à cadence
  // variable et l'encodeur casse (« Error opening encoder … incorrect
  // parameters such as bit_rate, rate, width or height »). fps=CFR avant encode.
  // + PLAFOND DE RÉSOLUTION : ce pré-rendu était encodé à la résolution SOURCE —
  // un rush 4K (2160×3840) se ré-encodait en 4K alors que la sortie finale fait
  // W×H. Coût CPU x4 pour ZÉRO gain visible (le plan est rescalé juste après).
  // On plafonne à 1,5× le canvas : marge suffisante pour un punch-in (scale>1)
  // sans payer le 4K. min(iw,…) → jamais d'upscale d'une petite source.
  // + GARDE DE PARITÉ : une dimension impaire (ex. crop téléphone 1215×2160) fait
  // refuser libx264 en yuv420p (chroma 4:2:0 = dimensions paires). trunc = filet.
  const capW = Math.round(W * 1.5), capH = Math.round(H * 1.5);
  // ⚠️ La virgule d'un min() DOIT être échappée pour le parseur de filtergraph
  // ('\,'), et en template literal JS il faut donc écrire '\\,' — sinon JS mange
  // le backslash, ffmpeg coupe le filtre sur la virgule (« Invalid size 'min(iw' »)
  // et timeEffectClip échoue EN SILENCE : vitesse/freeze/rampe/reverse ignorés.
  vf.push(`[${vL}]fps=${fps},scale=w=min(iw\\,${capW}):h=min(ih\\,${capH}):force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p[vout]`);
  if (hasAudio) af.push(`[${aL}]aresample=44100[aout]`);

  const out = path.join(dir, `timed_${idx}.mp4`);
  const args = ["-y", "-hide_banner", "-loglevel", "error"];
  if (start > 0) args.push("-ss", start.toFixed(3));
  args.push("-t", segLen.toFixed(3), "-i", abs, "-filter_complex", [...vf, ...af].join(";"), "-map", "[vout]");
  if (hasAudio) args.push("-map", "[aout]", "-c:a", "aac", "-b:a", "160k");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-r", String(fps), out);
  const { code, stderr } = await runFFmpeg(ffThreaded(args), 4 * 60 * 1000);
  if (code !== 0) { console.warn("[ai-editor/render] timeEffectClip KO:", stderr.slice(-200)); return null; }
  const { dur } = await probeAV(out);
  return { path: out, durationSec: Math.max(0.1, dur), hasAudio };
}

/* Progression 0→1 mise en forme par la courbe (expr ffmpeg). spring = easeOutBack
   (léger dépassement puis retour), easeOut = quadratique décéléré, linear = brut. */
function easeExpr(p: string, e: string): string {
  if (e === "linear") return p;
  if (e === "spring") return `(1+2.70158*pow((${p})-1,3)+1.70158*pow((${p})-1,2))`;
  return `(1-pow(1-(${p}),2))`; // easeOut (défaut)
}

/* ── Composition multi-média (chantier 4) : pré-rend un plan avec ses overlays et
   son layout (splitV/splitH/pip) dans UN fichier WxH → le graphe principal garde
   1 entrée/plan. base = source déjà coupée/retimée. Renvoie null si rien à composer. */
async function compositeClip(
  materials: { id: string; storedName: string; kind: string }[],
  userId: string, projectId: string,
  seg: EditSegment, base: { abs: string; start: number; len: number; hasAudio: boolean; loop?: boolean },
  W: number, H: number, fps: number, bg: string, dir: string, idx: number,
  /** Chemin réel d'un média : proxy SDR si le fichier est HDR. Sans ça, un b-roll
   *  iPhone HLG posé en incrustation entrait brut dans le composite et déviait
   *  les couleurs de tout le cadre (constaté en prod le 14/08/2026). */
  resolveSrc: (p: string) => string = (p) => p,
): Promise<{ path: string; durationSec: number; hasAudio: boolean } | null> {
  const layout: SegLayout = seg.layout && ["splitH", "splitV", "pip"].includes(seg.layout) ? seg.layout : "single";
  // Boîte de chaque incrustation (px, pairs pour libx264) : largeur en % du cadre ;
  // hauteur en % si fournie (média recadré cover), sinon aspect source — sauf
  // square/circle qui forcent une boîte CARRÉE. Les CARTES (color, sans média)
  // sont générées en source lavfi à la taille exacte de leur boîte.
  const evenPx = (v: number) => Math.max(16, Math.floor(v / 2) * 2);
  const boxOf = (o: SegOverlay) => {
    const wpx = evenPx(clamp(num(o.width, 32), 5, 100) / 100 * W);
    const squared = o.shape === "square" || o.shape === "circle";
    const hpx = squared ? wpx : o.height != null ? evenPx(clamp(num(o.height, 32), 5, 100) / 100 * H) : 0; // 0 = aspect source
    return { wpx, hpx };
  };
  type ResolvedOverlay = { abs: string | null; kind: string; o: SegOverlay; wpx: number; hpx: number };
  const resolved: ResolvedOverlay[] = [];
  for (const o of (seg.overlays ?? []).slice(0, 6)) {
    const { wpx, hpx } = boxOf(o);
    const mat = materials.find((m) => m.id === o?.materialId);
    if (mat && mat.kind !== "audio") {
      const oabs = resolveSrc(materialAbsPath(userId, projectId, mat.storedName));
      try { await fs.access(oabs); } catch { continue; }
      resolved.push({ abs: oabs, kind: mat.kind, o, wpx, hpx });
    } else if (!o?.materialId && typeof o?.color === "string" && /^#?[0-9a-fA-F]{6}$/.test(o.color)) {
      // CARTE DE COULEUR : panneau/fond/badge sans média.
      resolved.push({ abs: null, kind: "card", o, wpx, hpx: hpx || wpx });
    }
  }
  if (layout === "single" && !resolved.length) return null;   // rien à composer
  if (layout !== "single" && !resolved.length) return null;   // split sans 2e média → ignore

  const args = ["-y", "-hide_banner", "-loglevel", "error"];
  if (base.loop) args.push("-loop", "1");
  if (base.start > 0) args.push("-ss", base.start.toFixed(3));
  args.push("-t", base.len.toFixed(3), "-i", base.abs);
  for (const r of resolved) {
    if (r.abs === null) args.push("-f", "lavfi", "-t", base.len.toFixed(3), "-i", `color=c=${r.o.color!.startsWith("#") ? r.o.color : `#${r.o.color}`}:s=${r.wpx}x${r.hpx}:r=${fps}`);
    else if (r.kind === "image") args.push("-loop", "1", "-t", base.len.toFixed(3), "-i", r.abs);
    else {
      // L3 : point d'entrée dans la SOURCE de l'overlay (sinon chaque réutilisation
      // du même clip rejoue sa première seconde).
      const srcStart = Math.max(0, num(r.o.sourceStartSec, 0));
      if (srcStart > 0) args.push("-ss", srcStart.toFixed(3));
      args.push("-t", base.len.toFixed(3), "-i", r.abs);
    }
  }

  const vf: string[] = [];
  let acc: string;
  let firstPip = 0;
  if (layout === "splitV") {
    // vstack (robuste, contrairement à pad+overlay) : 2 panneaux empilés, W identique.
    const hh = Math.floor(H / 2 / 2) * 2; // hauteur paire (libx264)
    vf.push(`[0:v]scale=${W}:${hh}:force_original_aspect_ratio=increase,crop=${W}:${hh},setsar=1,fps=${fps},format=yuv420p[top]`);
    vf.push(`[1:v]scale=${W}:${H - hh}:force_original_aspect_ratio=increase,crop=${W}:${H - hh},setsar=1,fps=${fps},format=yuv420p[bot]`);
    vf.push(`[top][bot]vstack=inputs=2[cv0]`);
    acc = "cv0"; firstPip = 1;
  } else if (layout === "splitH") {
    const ww = Math.floor(W / 2 / 2) * 2; // largeur paire
    vf.push(`[0:v]scale=${ww}:${H}:force_original_aspect_ratio=increase,crop=${ww}:${H},setsar=1,fps=${fps},format=yuv420p[lft]`);
    vf.push(`[1:v]scale=${W - ww}:${H}:force_original_aspect_ratio=increase,crop=${W - ww}:${H},setsar=1,fps=${fps},format=yuv420p[rgt]`);
    vf.push(`[lft][rgt]hstack=inputs=2[cv0]`);
    acc = "cv0"; firstPip = 1;
  } else {
    // pip / single : base plein cadre, incrustations par-dessus.
    vf.push(`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${fps},format=yuv420p[cv0]`);
    acc = "cv0";
  }
  // Overlays restants en PIP (triés par zIndex), scale/opacity/position + fenêtre.
  const pips = resolved.map((r, k) => ({ r, k })).slice(firstPip).sort((a, b) => num(a.r.o.zIndex, 0) - num(b.r.o.zIndex, 0));
  let ci = 2;
  for (const { r, k } of pips) {
    const inIdx = k + 1;
    const o = r.o;
    const wpx = r.wpx, hpx = r.hpx;
    const op = clamp(num(o.opacity, 1), 0, 1);
    const xp = Math.round(clamp(num(o.x, 62), 0, 100) / 100 * W);
    const yp = Math.round(clamp(num(o.y, 60), 0, 100) / 100 * H);
    const st = num(o.startSec, 0), en = num(o.endSec, base.len);
    const label = `ov${k}`;

    // ── Animation entrée/sortie ──────────────────────────────────────────
    // Slides : on rend x/y dépendants de t (l'incrustation glisse depuis / vers un
    // bord, via overlay_w/overlay_h/main_w/main_h). fade/pop : opacité animée.
    const enter = OVERLAY_ANIMS.includes(String(o.enter)) ? String(o.enter) : "none";
    const exit = OVERLAY_ANIMS.includes(String(o.exit)) ? String(o.exit) : "none";
    const eas = OVERLAY_EASINGS.includes(String(o.easing)) ? String(o.easing) : "easeOut";
    const eIn = clamp(num(o.enterDuration, 0.4), 0.05, 3);
    const eOut = clamp(num(o.exitDuration, 0.4), 0.05, 3);
    const enterEnd = st + eIn;
    // La sortie ne démarre JAMAIS avant la fin de l'entrée (même bug que les
    // captions pop : sur une fenêtre courte, les deux fondus se chevauchaient
    // et l'alpha n'atteignait jamais 1 → incrustation translucide).
    const exitStart = Math.max(enterEnd + 0.02, en - eOut);
    const pe = easeExpr(`clip((t-${st.toFixed(2)})/${eIn.toFixed(2)},0,1)`, eas);
    const px = easeExpr(`clip((t-${exitStart.toFixed(2)})/${eOut.toFixed(2)},0,1)`, eas);
    // Position d'où l'on ENTRE (à p=0) → arrive à (xp,yp) à p=1.
    let enterX = `${xp}`, enterY = `${yp}`, exitX = `${xp}`, exitY = `${yp}`;
    if (enter === "slideLeft") enterX = `(main_w+(${xp}-main_w)*${pe})`;           // vient de la droite
    else if (enter === "slideRight") enterX = `((0-overlay_w)+(${xp}+overlay_w)*${pe})`; // vient de la gauche
    if (enter === "slideUp") enterY = `(main_h+(${yp}-main_h)*${pe})`;             // vient du bas
    else if (enter === "slideDown") enterY = `((0-overlay_h)+(${yp}+overlay_h)*${pe})`;   // vient du haut
    // Position vers laquelle on SORT (à p=1).
    if (exit === "slideLeft") exitX = `(${xp}+((0-overlay_w)-${xp})*${px})`;       // part à gauche
    else if (exit === "slideRight") exitX = `(${xp}+(main_w-${xp})*${px})`;         // part à droite
    if (exit === "slideUp") exitY = `(${yp}+((0-overlay_h)-${yp})*${px})`;         // part en haut
    else if (exit === "slideDown") exitY = `(${yp}+(main_h-${yp})*${px})`;          // part en bas
    const xExpr = (enterX === `${xp}` && exitX === `${xp}`) ? `${xp}`
      : `if(lt(t,${enterEnd.toFixed(2)}),${enterX},if(gt(t,${exitStart.toFixed(2)}),${exitX},${xp}))`;
    const yExpr = (enterY === `${yp}` && exitY === `${yp}`) ? `${yp}`
      : `if(lt(t,${enterEnd.toFixed(2)}),${enterY},if(gt(t,${exitStart.toFixed(2)}),${exitY},${yp}))`;
    // Opacité animée pour fade / pop (pop ≈ fondu rapide, pas de rebond d'échelle).
    let fadeChain = "";
    if (enter === "fade" || enter === "pop") fadeChain += `,fade=t=in:st=${st.toFixed(2)}:d=${eIn.toFixed(2)}:alpha=1`;
    if (exit === "fade" || exit === "pop") fadeChain += `,fade=t=out:st=${exitStart.toFixed(2)}:d=${eOut.toFixed(2)}:alpha=1`;

    // Échelle : carte lavfi déjà à la taille exacte ; média → recadrage COVER dans
    // la boîte w×h (height fourni ou shape carrée/ronde), sinon aspect source.
    const scalePart = r.abs === null ? "" : hpx > 0
      ? `scale=${wpx}:${hpx}:force_original_aspect_ratio=increase,crop=${wpx}:${hpx},`
      : `scale=${wpx}:-2,`;
    // Masque d'arrondi (enfin RÉEL) : SDF de rectangle arrondi sur l'alpha —
    // dx=max(|X-cx|-(w/2-r),0), dy idem, dedans ssi dx²+dy²≤r². circle = rayon
    // plein (la boîte est carrée) ; borderRadius en px @1080 → échelle du canvas.
    const radPx = r.o.shape === "circle"
      ? Math.floor(Math.min(wpx, hpx || wpx) / 2)
      : num(r.o.borderRadius, 0) > 0 ? Math.round(clamp(num(r.o.borderRadius, 0), 0, 400) * W / 1080) : 0;
    // B6 : rayon borné AUX DIMENSIONS RÉELLES dans l'expression (min(W,H)/2) —
    // un borderRadius plus grand que la boîte cassait le SDF (artefact plein
    // cadre au lieu d'un découpage).
    const R = `min(${radPx},min(W,H)/2)`;
    const maskPart = radPx > 0
      ? `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lte(pow(max(abs(X-W/2)-(W/2-${R}),0),2)+pow(max(abs(Y-H/2)-(H/2-${R}),0),2),pow(${R},2)),alpha(X,Y),0)',`
      : "";
    vf.push(`[${inIdx}:v]${scalePart}setsar=1,fps=${fps},format=rgba,${maskPart}colorchannelmixer=aa=${op.toFixed(3)}${fadeChain}[${label}]`);
    vf.push(`[${acc}][${label}]overlay=x='${xExpr}':y='${yExpr}':enable='between(t,${st.toFixed(2)},${en.toFixed(2)})'[cv${ci}]`); acc = `cv${ci}`; ci++;
  }
  vf.push(`[${acc}]format=yuv420p[vout]`);

  const out = path.join(dir, `comp_${idx}.mp4`);
  args.push("-filter_complex", vf.join(";"), "-map", "[vout]");
  if (base.hasAudio) args.push("-map", "0:a?", "-c:a", "aac", "-b:a", "160k");
  args.push("-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-r", String(fps), out);
  const { code, stderr } = await runFFmpeg(ffThreaded(args), 5 * 60 * 1000);
  if (code !== 0) { console.warn(`[ai-editor/render] compositeClip KO (layout=${layout}) :`, stderr.slice(-220)); return null; }
  const { dur } = await probeAV(out);
  if (dur < 0.1) { console.warn(`[ai-editor/render] compositeClip sortie vide (layout=${layout}) → repli plan simple`); return null; }
  console.log(`[ai-editor/render] compositeClip OK · layout=${layout} · ${resolved.length} média(s) · ${dur.toFixed(2)}s`);
  return { path: out, durationSec: dur, hasAudio: base.hasAudio };
}

/* ── MIXAGE MULTIPISTE ──────────────────────────────────────────────────────
   Le son des plans (le « lit ») + N pistes posées sur la timeline. Chaque
   piste est coupée dans sa source (startSec), calée à son instant du montage
   (atSec → adelay), puis COMPLÉTÉE DE SILENCE jusqu'à la fin du montage.
   ⚠ Ce bourrage n'est pas cosmétique : amix (sans l'option `normalize`,
   absente des vieux ffmpeg) renormalise quand une entrée SE TERMINE — le son
   des plans bondirait d'un coup à la fin de la musique. Toutes les entrées
   durent donc exactement la durée du montage, et on rétablit le niveau plein
   après amix (volume=N, amix divisant par N).
   · replace : coupe le son des plans PENDANT la fenêtre de la piste (rampes de
     30 ms pour éviter le clic), plus sur toute la vidéo — une voix off posée à
     5 s ne doit pas faire taire le hook parlé de 0 à 5 s.
   · duck : la piste baisse quand une VOIX parle — le son des plans, et les
     pistes de rôle "voice". Les bruitages ne déclenchent rien. */
const MAX_AUDIO_TRACKS = 16;
type ResolvedAudioTrack = { track: EditAudioTrack; inIdx: number; srcDur: number; label: string };

export function audioMixFilters(
  bedLabel: string, tracks: ResolvedAudioTrack[], total: number,
): { filters: string[]; map: string; notes: string[] } {
  const filters: string[] = [];
  const notes: string[] = [];
  const T = Math.max(0.1, total);
  const tot = T.toFixed(3);

  type Built = { label: string; duck: AudioDuck | null; voice: boolean; replace: [number, number] | null };
  const built: Built[] = [];
  // Usages par entrée → asplit (une même source peut nourrir plusieurs pistes).
  const uses = new Map<number, number>();
  const plans: Array<{ r: ResolvedAudioTrack; at: number; start: number; len: number }> = [];
  for (const r of tracks) {
    const t = r.track;
    const at = clamp(num(t.atSec, 0), 0, T);
    const start = Math.max(0, num(t.startSec, 0));
    const endMontage = t.endSec != null && num(t.endSec, 0) > 0.05 ? Math.min(num(t.endSec, T), T) : T;
    const len = Math.min(r.srcDur > 0 ? r.srcDur - start : Infinity, endMontage - at);
    if (!(len > 0.03)) {
      notes.push(`${r.label} ignorée : fenêtre vide (atSec ${at.toFixed(2)}s, startSec ${start.toFixed(2)}s, endSec ${t.endSec ?? "—"} — vérifie qu'elle démarre avant la fin du montage (${T.toFixed(1)}s) et avant la fin du fichier).`);
      continue;
    }
    plans.push({ r, at, start, len });
    uses.set(r.inIdx, (uses.get(r.inIdx) ?? 0) + 1);
  }
  if (!plans.length) return { filters, map: bedLabel, notes };

  const srcLabel = new Map<number, string[]>();
  for (const [inIdx, n] of uses) {
    if (n === 1) { srcLabel.set(inIdx, [`[${inIdx}:a]`]); continue; }
    const outs = Array.from({ length: n }, (_, j) => `[asrc${inIdx}_${j}]`);
    filters.push(`[${inIdx}:a]asplit=${n}${outs.join("")}`);
    srcLabel.set(inIdx, outs);
  }

  plans.forEach(({ r, at, start, len }, k) => {
    const t = r.track;
    const src = srcLabel.get(r.inIdx)!.shift()!;
    const vol = clamp(num(t.volume, 1), 0, 2);
    const fIn = clamp(num(t.fadeIn, 0), 0, Math.min(5, len / 2));
    const fOut = clamp(num(t.fadeOut, 0), 0, Math.min(5, len / 2));
    const fades = (fIn > 0.01 ? `,afade=t=in:st=0:d=${fIn.toFixed(3)}` : "")
      + (fOut > 0.01 ? `,afade=t=out:st=${(len - fOut).toFixed(3)}:d=${fOut.toFixed(3)}` : "");
    const ms = Math.round(at * 1000);
    const delay = ms > 0 ? `,adelay=${ms}|${ms}` : "";
    filters.push(
      `${src}atrim=start=${start.toFixed(3)}:duration=${len.toFixed(3)},asetpts=N/SR/TB,aresample=44100,aformat=channel_layouts=stereo,` +
      `volume=${vol.toFixed(3)}${fades}${delay},apad,atrim=0:${tot},asetpts=N/SR/TB[atk${k}]`,
    );
    const duckRaw = t.duck;
    const duckObj = duckRaw === true ? {} : (duckRaw && typeof duckRaw === "object" ? duckRaw : null);
    const duck = duckObj && (duckObj as AudioDuck).enabled !== false ? (duckObj as AudioDuck) : null;
    const role = t.role === "voice" || t.role === "music" || t.role === "sfx" ? t.role : (duck ? "music" : "voice");
    built.push({ label: `[atk${k}]`, duck, voice: role === "voice" && !duck, replace: t.mode === "replace" ? [at, at + len] : null });
  });

  // ── Le lit (son des plans), muet sur les fenêtres « replace ».
  // Gain = Π (1 − g_i), g_i = 1 dans la fenêtre i, 0 dehors, rampes de 30 ms
  // (pas de rampe sur un bord collé au début/à la fin de la vidéo : sinon le
  // son des plans « fuiterait » 30 ms à l'ouverture d'un replace intégral).
  const R = 0.03;
  const gates = built.filter((b) => b.replace).map((b) => {
    const [a, e] = b.replace!;
    const up = a > 0.001 ? `(t-${a.toFixed(3)})/${R}` : "1e9";
    const down = e < T - 0.001 ? `(${e.toFixed(3)}-t)/${R}` : "1e9";
    return `(1-clip(min(${up},${down}),0,1))`;
  });
  const bedGain = gates.length ? `,volume='${gates.join("*")}':eval=frame` : "";
  const ducked = built.filter((b) => b.duck);
  const voices = built.filter((b) => b.voice);
  filters.push(`${bedLabel}aresample=44100,aformat=channel_layouts=stereo${bedGain}${ducked.length ? ",asplit=2[abed][abedk]" : "[abed]"}`);

  if (ducked.length) {
    // Clé sidechain = ce qui PARLE : le lit (déjà muet là où un replace le coupe)
    // + les pistes voix. Chaque voix est dédoublée : une copie part au mix,
    // l'autre à la clé.
    const keyIns = ["[abedk]"];
    voices.forEach((v, j) => {
      filters.push(`${v.label}asplit=2[avm${j}][avk${j}]`);
      v.label = `[avm${j}]`;
      keyIns.push(`[avk${j}]`);
    });
    const keyOuts = ducked.map((_, j) => `[akey${j}]`);
    const keySrc = keyIns.length > 1
      ? `${keyIns.join("")}amix=inputs=${keyIns.length}:duration=first,volume=${keyIns.length}`
      : `${keyIns[0]}anull`;
    filters.push(keyOuts.length > 1 ? `${keySrc},asplit=${keyOuts.length}${keyOuts.join("")}` : `${keySrc}${keyOuts[0]}`);
    ducked.forEach((b, j) => {
      const d = b.duck!;
      // ⛔ `reduction` (en dB) était passé TEL QUEL comme RATIO du compresseur,
      // seuil fixe à 0,05 : sur une voix normale (~−20 dBFS), la musique ne
      // baissait que de ~4 dB au lieu des 12 promis — mesuré par le harnais.
      // Un compresseur réduit de (niveau − seuil) × (1 − 1/ratio) : on fixe un
      // ratio fort et on place le SEUIL sous le niveau d'une voix parlée
      // typique (VOICE_REF_DB) d'autant que la baisse demandée. Un `threshold`
      // explicite reste prioritaire.
      const VOICE_REF_DB = -20;
      const reductionDb = clamp(num(d.reduction, 12), 3, 30);
      const autoTh = Math.pow(10, (VOICE_REF_DB - reductionDb) / 20);
      const th = clamp(d.threshold != null ? num(d.threshold, autoTh) : autoTh, 0.002, 0.9).toFixed(4);
      const atk = clamp(num(d.attack, 0.1) * 1000, 1, 2000).toFixed(0);    // ms
      const rel = clamp(num(d.release, 0.4) * 1000, 1, 9000).toFixed(0);   // ms
      const out = `[adk${j}]`;
      filters.push(`${b.label}${keyOuts[j]}sidechaincompress=threshold=${th}:ratio=20:attack=${atk}:release=${rel}${out}`);
      b.label = out;
    });
  }

  const ins = ["[abed]", ...built.map((b) => b.label)];
  filters.push(`${ins.join("")}amix=inputs=${ins.length}:duration=first,volume=${ins.length}[amixed]`);
  return { filters, map: "[amixed]", notes };
}

export async function renderVariant(
  userId: string,
  projectId: string,
  plan: EditPlan,
  extra?: { derivedFrom?: string; onStart?: () => void; signal?: AbortSignal },
): Promise<{ variant: ProjectVariant; keyframes: OutKeyframe[]; durationSec: number; notes: string[] } | { error: string }> {
  const project = await getProject(userId, projectId);
  // Ce que le moteur a IGNORÉ ou ajusté, dit au monteur dans la réponse (règle
  // « échecs bruyants » : une piste sautée en silence = un user qui cherche son son).
  const renderNotes: string[] = [];
  if (!project) return { error: "Projet introuvable." };

  const segs = Array.isArray(plan.segments) ? plan.segments.slice(0, MAX_SEGMENTS) : [];
  console.log(`[ai-editor/render] moteur ${ENGINE_BUILD} · ${segs.length} plan(s) demandé(s)`);
  if (segs.length === 0) return { error: "Le plan doit contenir au moins un segment." };
  const [W, H] = CANVAS[plan.aspect ?? "9:16"] ?? CANVAS["9:16"];
  const fps = Math.round(clamp(num(plan.fps, 30), 15, 60));
  const bg = hex(plan.background, "#000000").replace("#", "0x"); // ffmpeg color

  // Dossier temp créé AVANT la boucle : les pré-rendus vitesse (timeEffectClip) y écrivent.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_render_"));
  const inputs: string[] = [];
  const vlabels: string[] = [];
  const alabels: string[] = [];
  const durs: number[] = [];
  const filters: string[] = [];
  // dir est créé avant la boucle → nettoyage sur les retours d'erreur de validation.
  const cleanFail = async (error: string): Promise<{ error: string }> => {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
    return { error };
  };

  // Garde de concurrence : attend un créneau libre avant de lancer le moindre
  // ffmpeg lourd. Empêche qu'un pic de rendus (ou un rendu qui déraille) sature
  // le serveur pour tout le monde. Libéré dans le finally.
  await acquireRenderSlot(extra?.signal);
  // Le créneau est obtenu → le travail commence VRAIMENT ici. Tout ce qui
  // précède était de l'attente en file : on le fait savoir à l'appelant.
  try { extra?.onStart?.(); } catch { /* purement informatif */ }
  const tStart = Date.now();
  const elapsed = () => Date.now() - tStart;
  const overDeadline = () => elapsed() > RENDER_DEADLINE_MS;
  const deadlineFail = (stage: string) =>
    cleanFail(`Rendu trop long (${Math.round(elapsed() / 1000)}s, limite ${Math.round(RENDER_DEADLINE_MS / 1000)}s) — abandonné à l'étape « ${stage} » pour ne pas bloquer le serveur. Allège le plan : moins de plans composités (overlays), moins d'effets de vitesse, ou des rushs moins lourds (4K → 1080p).`);
  // Annulation demandée (cancel_render) : on s'arrête à la prochaine frontière
  // d'étape — et le signal tue aussi le ffmpeg EN COURS via runFFmpeg.
  const aborted = () => extra?.signal?.aborted === true;
  const abortFail = () => cleanFail("Rendu annulé à ta demande — créneau libéré, rien n'est facturé.");
  // Chaque appel ffmpeg est borné par le TEMPS RESTANT de la deadline globale
  // (plancher 15 s pour laisser l'erreur sortir proprement). Sans ça, 3 passes
  // captions à 10 min chacune pouvaient occuper un créneau ~30 min alors que la
  // limite affichée est de 8 min (incident du 18/09 : 2 rendus « fantômes »).
  const ffBudget = (capMs = 10 * 60 * 1000) => Math.max(15_000, Math.min(capMs, RENDER_DEADLINE_MS - elapsed()));

  // Tout le corps est enveloppé : AUCUNE exception ne remonte nue au MCP → message
  // exploitable (préparation des plans, composite, ffmpeg…) + nettoyage garanti.
  try {
  // Annulé pendant l'attente en file → on rend le créneau tout de suite.
  if (aborted()) return await abortFail();
  // Couleur de la matière : si TOUS les rushs vidéo du plan partagent le même
  // profil HDR, on reporte leurs étiquettes sur le rendu. Profils mélangés
  // (HDR + SDR) → on ne tague pas : taguer tout en HDR abîmerait les plans SDR.
  let srcColor: SrcColor | null = null;
  const colorByPath = new Map<string, SrcColor | null>();
  {
    // Les INCRUSTATIONS comptent autant que les plans : un b-roll HDR posé en
    // overlay n'était ni sondé ni converti, et repeignait tout le cadre.
    const ids = [...segs.map((sg) => sg.materialId), ...segs.flatMap((sg) => (sg.overlays ?? []).map((o) => o?.materialId))];
    const paths = [...new Set(ids.map((id) => project.materials.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => !!m && m.kind === "video")
      .map((m) => materialAbsPath(userId, projectId, m.storedName)))];
    const probed = await Promise.all(paths.map(async (pp) => [pp, await probeColor(pp).catch(() => null)] as const));
    for (const [pp, info] of probed) colorByPath.set(pp, info);
    // ⚠ Les fichiers NON SONDABLES comptent comme non-HDR. Ils étaient écartés du
    // décompte (`.filter(Boolean)` avant le vote) : un projet mêlant un rush HLG
    // et un fichier dont la ligne couleur n'est pas lisible était déclaré « tout
    // HDR », et la sortie recevait des étiquettes HDR alors qu'elle contient des
    // plans SDR et des PNG. Tout le cadre était alors réinterprété par le lecteur
    // — logos et blancs compris. En cas de doute, on NE TAGUE PAS.
    const infos = probed.map(([, i]) => i);
    const hdr = infos.filter((c): c is SrcColor => !!c?.isHDR);
    if (hdr.length && hdr.length === infos.length && infos.length > 0) {
      const same = hdr.every((c) => c.space === hdr[0].space && c.trc === hdr[0].trc && c.primaries === hdr[0].primaries);
      if (same) {
        srcColor = hdr[0];
        // ⚠ Ce message annonçait « étiquettes préservées » AVANT de savoir si la
        // conversion aurait lieu — elle a lieu presque toujours, et la sortie est
        // alors taguée bt709. Le log a fait conclure à tort à une double
        // conversion chez le lecteur. On décrit ce qu'on SAIT à cet instant.
        console.log(`[ai-editor/render] source HDR détectée (${srcColor.space}/${srcColor.primaries}/${srcColor.trc}) — décision d'étiquetage prise après conversion`);
      } else console.log("[ai-editor/render] profils HDR différents entre rushs → pas de report d'étiquettes");
    } else if (hdr.length) {
      console.log(`[ai-editor/render] matière MIXTE (${hdr.length} HDR / ${infos.length}) → pas de report d'étiquettes (les plans SDR seraient faussés)`);
    }
  }
  // Rushs HDR → proxy SDR (une fois par fichier, mis en cache). Si aucun ffmpeg
  // capable de tonemapper n'est dispo, `sdrProxy` renvoie l'original et on
  // retombe sur la préservation des étiquettes (colorArgs ci-dessous).
  const srcOverride = new Map<string, string>();
  /** Chemin RÉEL à utiliser pour un fichier (proxy SDR si disponible). */
  function srcPath(pp: string): string { return srcOverride.get(pp) ?? pp; }
  // ⛔ RÉGRESSION PROD 2026-08-14 — la conversion était conditionnée à
  // `srcColor?.isHDR`, or `srcColor` n'est renseigné QUE si TOUS les rushs sont
  // HDR et partagent le même profil. Dès qu'un montage MÉLANGEAIT un rush iPhone
  // HLG et un rush SDR (« matière MIXTE » dans les logs), AUCUNE conversion
  // n'avait lieu : le plan HLG entrait brut dans le graphe, ses couleurs BT.2020
  // étaient interprétées comme du BT.709 → image saturée, blancs déviés.
  // Deux décisions INDÉPENDANTES qui étaient à tort liées :
  //   · convertir un fichier HDR en SDR   → PAR FICHIER, toujours ;
  //   · reporter les étiquettes HDR       → seulement si tout est HDR et pareil.
  for (const [pp, info] of colorByPath) {
    if (!info?.isHDR) continue;
    const use = await sdrProxy(pp, info);
    if (use !== pp) srcOverride.set(pp, use);
  }
  const convertedAll = srcOverride.size > 0 && [...colorByPath].every(([pp, info]) => !info?.isHDR || srcOverride.has(pp));
  // Converti en SDR → surtout PAS d'étiquettes HDR sur la sortie.
  const colorArgs = convertedAll ? [] : colorTagArgs(srcColor);
  // On dit la DÉCISION finale d'étiquetage, pas un slogan : c'est elle qu'on
  // vient vérifier dans les logs quand une couleur paraît fausse.
  if (convertedAll) console.log("[ai-editor/render] rushs HDR convertis en SDR → sortie étiquetée bt709 (aucune étiquette HDR résiduelle)");
  else if (colorArgs.length) console.log(`[ai-editor/render] ⚠ sortie étiquetée ${srcColor?.space}/${srcColor?.primaries}/${srcColor?.trc} — contenu NON converti (pas de binaire capable ?)`);



  // ── B1 · MUTUALISATION DES DÉCODEURS ────────────────────────────────────────
  // ffmpeg ouvre un DÉCODEUR (threads + FD) par -i : à ~23 inputs vidéo le
  // process sature (EAGAIN « Resource temporarily unavailable ») alors qu'un
  // montage rythmé (0,9 s/plan) demande 40+ plans du MÊME rush. Fix : un input
  // UNIQUE par fichier utilisé ≥ 2 fois par des plans « simples » (sans retime
  // ni composition — ceux-là pré-rendent leur propre fichier), splitté en N
  // branches trim/atrim dans le graphe. 1 fichier = 1 décodeur, N plans.
  let nInputs = 0;
  const pushIn = (...a: string[]): number => { inputs.push(...a); return nInputs++; };
  const probeCache = new Map<string, { dur: number; hasAudio: boolean }>();
  const probeOnce = async (p: string) => {
    let r = probeCache.get(p);
    if (!r) { r = await probeAV(p); probeCache.set(p, r); }
    return r;
  };
  // Reflet EXACT du déclencheur de timeEffectClip (retime → fichier pré-rendu dédié).
  const needsTimeEffect = (s: EditSegment): boolean => {
    const spd = clamp(num(s.speed, 1), 0.25, 4);
    const ramp = s.speedRamp && Number.isFinite(Number(s.speedRamp.from)) && Number.isFinite(Number(s.speedRamp.to))
      ? { from: clamp(num(s.speedRamp.from, 1), 0.25, 4), to: clamp(num(s.speedRamp.to, 1), 0.25, 4) } : null;
    return !!s.reverse || (!!ramp && Math.abs(ramp.from - ramp.to) > 0.01) || s.freezeAt != null || Math.abs(spd - 1) > 0.001;
  };
  const isComposite = (s: EditSegment): boolean => !!(s.overlays?.length || (s.layout && s.layout !== "single"));
  // La mutualisation n'a de sens QUE pour éviter l'EAGAIN (~23 décodeurs). En
  // dessous, on garde le chemin historique (-ss/-t par plan), éprouvé depuis le
  // début et vérifié en prod. Un montage de 3 plans n'a AUCUNE raison de payer
  // le risque d'un chemin plus récent — ceinture ET bretelles après la
  // régression de durée signalée en prod (36 s au lieu de 6 s).
  // ⛔ DÉSACTIVÉE PAR DÉFAUT (999) : en PROD ce chemin produit des plans qui
  // débordent leur durée (×9 sur 21 plans, ×20 sur 39) alors que le MÊME
  // filtergraph rend juste en local sur toutes les sources reproductibles
  // (propre, 4K verticale, edit list/PTS décalés) et que les longueurs
  // calculées sont correctes. Tant que la divergence prod/local n'est pas
  // expliquée, on n'expose pas les users à un montage faux : le chemin
  // historique -ss/-t (un input par plan) reprend TOUT. Réactivable pour
  // investigation via AI_EDITOR_SHARE_FROM.
  const SHARE_FROM_SEGMENTS = Math.max(2, parseInt(process.env.AI_EDITOR_SHARE_FROM ?? "999", 10));
  const useSharing = segs.length >= SHARE_FROM_SEGMENTS;
  // Pré-passe : compte les usages « simples » de chaque rush vidéo.
  const plainUse = new Map<string, number>();
  for (const s of useSharing ? segs : []) {
    const m = project.materials.find((x) => x.id === s.materialId);
    if (!m || m.kind !== "video" || isComposite(s) || needsTimeEffect(s)) continue;
    const p = srcPath(materialAbsPath(userId, projectId, m.storedName));
    plainUse.set(p, (plainUse.get(p) ?? 0) + 1);
  }
  // Fichiers partagés : 1 input + split/asplit en amont du graphe.
  const sharedVideo = new Map<string, { inIdx: number; used: number; hasAudio: boolean }>();
  for (const [p, count] of plainUse) {
    if (count < 2) continue;
    try { await fs.access(p); } catch { continue; }
    const { hasAudio } = await probeOnce(p);
    const inIdx = pushIn("-i", p);
    filters.push(`[${inIdx}:v]split=${count}${Array.from({ length: count }, (_, j) => `[sv${inIdx}_${j}]`).join("")}`);
    if (hasAudio) filters.push(`[${inIdx}:a]asplit=${count}${Array.from({ length: count }, (_, j) => `[sa${inIdx}_${j}]`).join("")}`);
    sharedVideo.set(p, { inIdx, used: 0, hasAudio });
  }

  // Sans mutualisation, chaque plan ouvre son décodeur : au-delà de ~22 entrées
  // ffmpeg rend EAGAIN (« Resource temporarily unavailable ») et tue le rendu.
  // On refuse AVANT, avec une consigne exploitable, plutôt que d'échouer au
  // bout de plusieurs minutes de calcul.
  const overlayInputs = segs.reduce((n, sg) => n + Math.min(6, sg.overlays?.length ?? 0), 0);
  if (!useSharing && segs.length + overlayInputs > MAX_SEGMENT_INPUTS) {
    return cleanFail(
      `Trop de plans pour un seul rendu : ${segs.length} plan(s)${overlayInputs ? ` + ${overlayInputs} incrustation(s)` : ""} (max ${MAX_SEGMENT_INPUTS}). ` +
      `Regroupe les plans contigus (un plan de 2 s vaut mieux que quatre de 0,5 s), ou fabrique la variante en deux temps.`,
    );
  }

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const mat = project.materials.find((m) => m.id === seg.materialId);
    if (!mat) return cleanFail(`Matière introuvable : ${seg.materialId}. Utilise l'"id" exact renvoyé par list_material.`);
    if (mat.kind === "audio") return cleanFail(`${mat.name} est un fichier audio — mets-le dans le champ "audio" (piste sonore), pas dans segments.`);
    const absSrc = materialAbsPath(userId, projectId, mat.storedName);
    try { await fs.access(absSrc); } catch { return cleanFail(`Fichier manquant pour ${mat.name}.`); }
    const abs = srcPath(absSrc); // proxy SDR si le rush est HDR
    // Recadrage (chantier 2) : flip/rotate/punch-in appliqué AVANT fit/motion.
    const pre = spatialPrefix(seg, bg);
    // B5 : le grade s'applique AU MÉDIA, AVANT le pad → les bandes letterbox
    // (fond de composition) ne sont jamais teintées/éclaircies par la colorimétrie.
    const segGrade = gradeChain(seg.grade ?? plan.grade);
    const gradePre = segGrade ? `${segGrade},` : "";
    let gradedPrePad = false;
    // motion sur VIDÉO : appliqué en post sur [v_i] (les images l'ont déjà baked via
    // imageVideoFilter/zoompan). Actif seulement pour un rush vidéo NON composité.
    let videoMotionOk = false;

    if (mat.kind === "image") {
      const dur = Math.max(1 / 30, seg.endSec != null && seg.startSec != null ? seg.endSec - seg.startSec : seg.endSec ?? IMG_DEFAULT_SEC);
      // Composition (chantier 4) sur une image de base.
      const comp = (seg.overlays?.length || (seg.layout && seg.layout !== "single"))
        ? await compositeClip(project.materials, userId, projectId, seg, { abs, start: 0, len: dur, hasAudio: false, loop: true }, W, H, fps, bg, dir, i, srcPath)
        : null;
      if (comp) {
        const inIdx = pushIn("-i", comp.path);
        filters.push(`[${inIdx}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,${gradePre}pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${comp.durationSec.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        durs.push(comp.durationSec);
        gradedPrePad = true;
      } else {
        const motion = normMotion(seg.motion);
        const intensity = clamp(num(seg.motionIntensity, 1), 0.2, 3);
        // Défaut blurFill (image sur fond flou) : meilleur que des bandes noires sur du vertical.
        const fit: SegFit = seg.fit === "cover" || seg.fit === "contain" ? seg.fit : "blurFill";
        // handheld/none = image bouclée bornée (-t) ; zoom/pan = 1 seule image (zoompan la déploie).
        const inIdx = motion === "none" || motion === "handheld"
          ? pushIn("-loop", "1", "-t", dur.toFixed(3), "-i", abs)
          : pushIn("-i", abs);
        filters.push(imageVideoFilter(inIdx, i, W, H, fps, bg, dur, motion, intensity, fit, pre));
        filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${dur.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        durs.push(dur);
      }
    } else {
      const { dur: fullDur, hasAudio } = await probeOnce(abs);
      const start = seg.startSec != null ? Math.max(0, num(seg.startSec, 0)) : 0;
      const end = seg.endSec != null ? num(seg.endSec, 0) : null;
      const segLen = Math.max(0.1, (end != null ? end : fullDur) - start);
      // Effets VITESSE (chantier 1) : si le plan a speed/freeze/rampe/reverse, on
      // pré-rend un clip retimé (durée PROBÉE) qu'on injecte comme source du plan.
      // needsTimeEffect ne fait que refléter le déclencheur interne — l'appel reste
      // la source de vérité (null = pas de retime).
      const timed = needsTimeEffect(seg) ? await timeEffectClip(abs, start, segLen, seg, dir, i, fps, W, H) : null;
      // Composition (chantier 4) : overlays/layout → pré-rend un plan composité WxH.
      const baseSrc = timed
        ? { abs: timed.path, start: 0, len: timed.durationSec, hasAudio: timed.hasAudio }
        : { abs, start, len: segLen, hasAudio };
      const comp = (seg.overlays?.length || (seg.layout && seg.layout !== "single"))
        ? await compositeClip(project.materials, userId, projectId, seg, baseSrc, W, H, fps, bg, dir, i, srcPath)
        : null;
      if (comp) {
        const inIdx = pushIn("-i", comp.path); // déjà WxH composité
        filters.push(`[${inIdx}:v]setpts=PTS-STARTPTS,scale=${W}:${H}:force_original_aspect_ratio=decrease,${gradePre}pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        if (comp.hasAudio) filters.push(`[${inIdx}:a]asetpts=N/SR/TB,aresample=44100,aformat=channel_layouts=stereo[a${i}]`);
        else filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${comp.durationSec.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        durs.push(comp.durationSec);
        gradedPrePad = true;
      } else if (timed) {
        const inIdx = pushIn("-i", timed.path); // déjà coupé + retimé (pas de re-cut)
        filters.push(`[${inIdx}:v]setpts=PTS-STARTPTS,${pre}scale=${W}:${H}:force_original_aspect_ratio=decrease,${gradePre}pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        if (timed.hasAudio) filters.push(`[${inIdx}:a]asetpts=N/SR/TB,aresample=44100,aformat=channel_layouts=stereo[a${i}]`);
        else filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${timed.durationSec.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        durs.push(timed.durationSec);
        videoMotionOk = true;
        gradedPrePad = true;
      } else if (sharedVideo.has(abs)) {
        // ── B1 : plan « simple » d'un fichier PARTAGÉ → branche split/trim du
        // décodeur unique (validé ffmpeg 4.4 : trim=start/end + setpts exacts).
        const sh = sharedVideo.get(abs)!;
        const j = sh.used++;
        // `duration=` (RELATIF au start) et non `end=` (ABSOLU) : `end` dépend de
        // la base de temps du conteneur — sur un fichier dont les PTS ne
        // démarrent pas à 0 (exports 4K, edit list, offset de conteneur), un
        // `end` absolu produit un plan de la mauvaise longueur. `duration` est
        // sans ambiguïté : la sortie dure exactement segLen, quelle que soit la
        // base de temps. Idem audio. + le trim final borne toute dérive.
        filters.push(`[sv${sh.inIdx}_${j}]trim=start=${start.toFixed(3)}:duration=${segLen.toFixed(3)},setpts=PTS-STARTPTS,trim=duration=${segLen.toFixed(3)},${pre}scale=${W}:${H}:force_original_aspect_ratio=decrease,${gradePre}pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        if (sh.hasAudio) filters.push(`[sa${sh.inIdx}_${j}]atrim=start=${start.toFixed(3)}:duration=${segLen.toFixed(3)},asetpts=N/SR/TB,atrim=duration=${segLen.toFixed(3)},aresample=44100,aformat=channel_layouts=stereo[a${i}]`);
        else filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${segLen.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        durs.push(segLen);
        videoMotionOk = true;
        gradedPrePad = true;
      } else {
        // Fichier utilisé UNE fois : coupe au niveau de l'INPUT (-ss avant -i =
        // seek précis sans décoder le début ; -t borne la durée).
        // startSec/endSec = points d'entrée/sortie DANS le fichier (cf. get_material).
        const inIdx = start > 0
          ? (inputs.push("-ss", start.toFixed(3)), pushIn("-t", segLen.toFixed(3), "-i", abs))
          : pushIn("-t", segLen.toFixed(3), "-i", abs);
        filters.push(`[${inIdx}:v]setpts=PTS-STARTPTS,${pre}scale=${W}:${H}:force_original_aspect_ratio=decrease,${gradePre}pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${bg},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
        if (hasAudio) {
          // L'audio est déjà coupé par le seek d'input → pas de re-trim (sync garantie).
          filters.push(`[${inIdx}:a]asetpts=N/SR/TB,aresample=44100,aformat=channel_layouts=stereo[a${i}]`);
        } else {
          filters.push(`anullsrc=r=44100:cl=stereo,atrim=0:${segLen.toFixed(3)},asetpts=N/SR/TB[a${i}]`);
        }
        durs.push(segLen);
        videoMotionOk = true;
        gradedPrePad = true;
      }
    }
    // ── EFFETS PAR PLAN, enchaînés sur [v_i] (ordre : masque → mouvement → secousse
    //    → glitch → colorimétrie → fondu). curLabel suit la dernière sortie.
    let curLabel = `[v${i}]`;
    const dur_i = durs[durs.length - 1] ?? 0;

    // 1. Flou / pixelisation de ZONES (masquage visage/pseudo/logo/numéro).
    if (Array.isArray(seg.blurRegions) && seg.blurRegions.length) {
      const br = blurRegionFilters(curLabel, i, W, H, seg.blurRegions);
      if (br.chain.length) { filters.push(...br.chain); curLabel = br.out; }
    }
    // 2. Mouvement sur RUSH VIDÉO (zoom/pan/handheld) — se compose avec le punch-in.
    const segMotion = normMotion(seg.motion);
    if (videoMotionOk && segMotion !== "none") {
      const mInt = clamp(num(seg.motionIntensity, 1), 0.2, 3);
      filters.push(videoMotionFilter(curLabel, `[vmo${i}]`, W, H, fps, segMotion, mInt, dur_i));
      curLabel = `[vmo${i}]`;
    }
    // 3. Secousses ponctuelles (calées sur les beats/drops).
    if (Array.isArray(seg.shakeAt) && seg.shakeAt.length) {
      const sh = shakeFilter(curLabel, `[vsk${i}]`, W, H, fps, seg.shakeAt);
      if (sh) { filters.push(sh); curLabel = `[vsk${i}]`; }
    }
    // 3bis. Zoom punch d'accroche (coup de zoom sur un temps fort).
    if (seg.zoomPunch && Number.isFinite(Number(seg.zoomPunch.at))) {
      const zp = zoomPunchFilter(curLabel, `[vzp${i}]`, W, H, fps, seg.zoomPunch);
      if (zp) { filters.push(zp); curLabel = `[vzp${i}]`; }
    }
    // 4. Rafale glitch sur l'ouverture (transition "glitch").
    if (String(seg.transition) === "glitch" && i > 0) {
      const gInt = clamp(num(seg.glitchIntensity, 0.6), 0, 1);
      const gDur = clamp(num(seg.transitionDuration, 0.18), 0.05, Math.max(0.06, dur_i * 0.5));
      filters.push(glitchBurstFilter(curLabel, `[vgl${i}]`, gInt, gDur));
      curLabel = `[vgl${i}]`;
    }
    // 5. Grade PAR PLAN — déjà appliqué AVANT le pad pour les plans vidéo/composités
    // (B5 : letterbox jamais teinté) ; reste ici pour les images simples
    // (imageVideoFilter gère son propre fond, dérivé du média).
    if (segGrade && !gradedPrePad) { filters.push(`${curLabel}${segGrade}[vg${i}]`); curLabel = `[vg${i}]`; }

    // 6. Fondu AU NOIR/BLANC au niveau du plan (fadeIn depuis fadeColor, fadeOut vers
    // fadeColor). On superpose un plan de couleur dont l'alpha monte/descend : en
    // linéaire via fade natif, en easeInOut via un lut smoothstep sur l'alpha (cinéma).
    const fIn = clamp(num(seg.fadeIn, 0), 0, 2);
    const fOut = clamp(num(seg.fadeOut, 0), 0, 2);
    if (dur_i > 0.05 && (fIn > 0.02 || fOut > 0.02)) {
      const fcol = /^#?[0-9a-zA-Z]{1,20}$/.test(String(seg.fadeColor ?? "")) ? String(seg.fadeColor).replace(/^#/, "0x") : "black";
      const smooth = seg.fadeEasing === "linear" ? "" : `,lut=c3='clip(255*(pow(val/255,2)*(3-2*(val/255))),0,255)'`;
      let cur = curLabel;
      if (fIn > 0.02) {
        // Couleur pleine qui se retire (alpha 1→0) sur [0,fIn] → le plan apparaît.
        filters.push(`color=c=${fcol}:s=${W}x${H}:r=${fps}:d=${(fIn + 0.1).toFixed(2)},format=rgba,fade=t=out:st=0:d=${fIn.toFixed(2)}:alpha=1${smooth}[fci${i}]`);
        filters.push(`${cur}[fci${i}]overlay=0:0:eof_action=pass:format=auto[vfi${i}]`); cur = `[vfi${i}]`;
      }
      if (fOut > 0.02) {
        const st = Math.max(0, dur_i - fOut);
        // Couleur pleine qui arrive (alpha 0→1) sur [dur-fOut,dur] → le plan disparaît.
        filters.push(`color=c=${fcol}:s=${W}x${H}:r=${fps}:d=${(dur_i + 0.1).toFixed(2)},format=rgba,fade=t=in:st=${st.toFixed(2)}:d=${fOut.toFixed(2)}:alpha=1${smooth}[fco${i}]`);
        filters.push(`${cur}[fco${i}]overlay=0:0:eof_action=pass:format=auto[vfo${i}]`); cur = `[vfo${i}]`;
      }
      filters.push(`${cur}format=yuv420p[vf${i}]`); curLabel = `[vf${i}]`;
    }
    vlabels.push(curLabel);
    alabels.push(`[a${i}]`);
  }

  // Uniformise le TIMEBASE de tous les plans avant assemblage. xfade/concat exigent
  // un TB commun : un plan composité (mp4 pré-rendu) arrive avec un TB différent, ce
  // qui faisait PERDRE les frames du 2e plan lors d'un xfade (transition sur un plan
  // composite). settb=1/fps + fps garantit une base identique et CFR partout.
  // COUTURES AUDIO : micro-fondu (~12 ms) en entrée ET sortie de chaque plan — le
  // concat des cuts est sec, la forme d'onde saute à la jointure → clic/pop audible,
  // surtout sur les micro-coupes du nettoyage de rush. 12 ms ramènent l'onde à zéro
  // aux bords, inaudible à l'oreille (< seuil de perception d'un fondu). Si la durée
  // réelle diffère de durs[i], le fade-out tombe hors plage → simple no-op (pas pire
  // qu'avant). Plans très courts : fondu réduit (≥ 4 ms), jamais plus d'1/8 du plan.
  for (let i = 0; i < segs.length; i++) {
    // format+setsar en plus du fps/TB : xfade refuse deux entrées de format de
    // pixels ou de rapport de pixels différents, et les plans pré-rendus (vitesse,
    // composite) sortent d'un mp4 dont le SAR peut différer des plans décodés
    // directement. Sans effet quand tout concorde déjà.
    filters.push(`${vlabels[i]}fps=${fps},format=yuv420p,setsar=1,setpts=PTS-STARTPTS,settb=1/${fps}[vn${i}]`);
    const sf = Math.min(0.012, Math.max(0.004, durs[i] / 8));
    const foSt = Math.max(0, durs[i] - sf);
    // L1 : volume/mute PAR PLAN (b-roll muet sous une voix off, plan atténué…).
    const segVol = segs[i].mute ? 0 : clamp(num(segs[i].volume, 1), 0, 2);
    const volPart = segVol !== 1 ? `volume=${segVol.toFixed(3)},` : "";
    filters.push(`${alabels[i]}aresample=44100,${volPart}afade=t=in:st=0:d=${sf.toFixed(4)},afade=t=out:st=${foSt.toFixed(4)}:d=${sf.toFixed(4)},asetpts=N/SR/TB,asettb=1/44100[an${i}]`);
    vlabels[i] = `[vn${i}]`;
    alabels[i] = `[an${i}]`;
  }

  const outPath = path.join(dir, "variant.mp4");
  const posterPath = path.join(dir, "poster.jpg");

    // Assemblage → sortie fixe [vasm][aasm]. Soit concat sec (cut), soit un
    // fold xfade/acrossfade quand des transitions sont demandées. Sortie fixe →
    // repli propre sur le concat si les transitions échouent.
    const wantTransitions = segs.some((s, i) => i > 0 && xfadeTransition(s));
    // Durée totale du montage (identique au calcul d'assemblage) — sert à caler la
    // piste audio en mode "replace" (pad/coupe exacte).
    const totalVideoDur = (): number => {
      if (!wantTransitions) return durs.reduce((a, b) => a + b, 0);
      let acc = durs[0];
      for (let i = 1; i < segs.length; i++) {
        const name = xfadeTransition(segs[i]);
        const ti = name ? transitionLen(segs[i].transitionDuration, durs[i], durs[i - 1]) : 0;
        acc += ti <= 0 ? durs[i] : durs[i] - ti;
      }
      return acc;
    };
    // ── VIGNETTES DE CONTRÔLE : SUR LES ÉVÉNEMENTS, PAS À INTERVALLE FIXE ─────
    // Une transition dure 0,15 à 0,4 s. Des vignettes à intervalle régulier ne
    // tombent JAMAIS dessus : le monteur ne peut ni valider ni infirmer qu'elle
    // s'applique — angle mort complet sur une fonctionnalité entière (constaté
    // au test du 14/08 : 5 vignettes, 6 transitions, aucune intersection).
    // On vise donc ce que le PLAN a DÉCLARÉ, converti dans le temps du montage
    // final (les transitions raccourcissent la timeline : un événement à 3 s
    // dans le plan n° 4 n'est pas à 3 s dans la sortie).
    const eventTimes: number[] = [];
    {
      const segStart: number[] = [0];
      let acc = durs[0];
      for (let i = 1; i < segs.length; i++) {
        const name = xfadeTransition(segs[i]);
        const ti = wantTransitions && name
          ? transitionLen(segs[i].transitionDuration, durs[i], durs[i - 1]) : 0;
        segStart[i] = acc - ti;
        acc += durs[i] - ti;
        // MILIEU du fondu : le seul instant où les deux plans sont visibles
        // ensemble. Sur un cut, juste après le raccord (le nouveau plan).
        eventTimes.push(ti > 0 ? segStart[i] + ti / 2 : segStart[i] + 0.08);
      }
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        const zp = s.zoomPunch;
        if (zp && Number.isFinite(num(zp.at, NaN))) eventTimes.push(segStart[i] + num(zp.at, 0));
        for (const k of s.shakeAt ?? []) if (Number.isFinite(num(k?.t, NaN))) eventTimes.push(segStart[i] + num(k!.t, 0));
        // Incrustation : au premier tiers, une fois son animation d'entrée finie.
        for (const o of s.overlays ?? []) eventTimes.push(segStart[i] + num(o?.startSec, 0) + 0.3);
      }
      for (const c of (plan.captions ?? [])) {
        const a = num(c?.startSec, NaN), b = num(c?.endSec, NaN);
        if (Number.isFinite(a) && Number.isFinite(b) && b > a) eventTimes.push((a + b) / 2);
      }
    }

    // Garde de durée : la variante cible le short-form. Au-delà de 90 s on rejette
    // (message exploitable) plutôt que de rendre une vidéo hors-cible et coûteuse.
    const plannedDur = totalVideoDur();
    if (plannedDur > VARIANT_MAX_SEC + 2) {
      return cleanFail(`Variante trop longue : ${plannedDur.toFixed(1)}s (max ${VARIANT_MAX_SEC}s). Retire des plans ou raccourcis-les.`);
    }
    // NB : on assemble à partir des labels FINAUX par plan (vlabels/alabels, déjà
    // gradés/fondus/floutés/secoués), pas de [v_i] bruts → tous les effets par plan
    // survivent aux transitions.
    const assemble = (useTrans: boolean): string[] => {
      if (!useTrans) {
        const interleaved = segs.map((_, i) => `${vlabels[i]}${alabels[i]}`).join("");
        return [`${interleaved}concat=n=${segs.length}:v=1:a=1[vasm][aasm]`];
      }
      const af: string[] = [];
      let vAcc = vlabels[0], aAcc = alabels[0], accDur = durs[0]; // labels crochetés
      for (let i = 1; i < segs.length; i++) {
        const name = xfadeTransition(segs[i]);
        const ti = name ? transitionLen(segs[i].transitionDuration, durs[i], durs[i - 1]) : 0;
        const vo = `[vt${i}]`, ao = `[at${i}]`;
        if (ti <= 0) { // cut (ou glitch) → concat 2 à 2
          // ⛔ RÉGRESSION PROD 2026-08-14 — `fps` APRÈS le concat n'est PAS
          // cosmétique : `concat` déclare sa cadence de sortie INCONNUE (1/0), et
          // `xfade` EXIGE une cadence constante (« The inputs needs to be a constant
          // frame rate; current rate of 1/0 is invalid » → code -22). Dès qu'un
          // montage MÉLANGE des cuts et des transitions — le cas normal —, le
          // concat du cut alimentait le xfade suivant et TOUT le graphe échouait :
          // aucune transition appliquée, plus un réencodage complet de repli en
          // coupes sèches à chaque rendu. Reproduit sur ffmpeg 4.4 ET 8.1.2.
          af.push(`${vAcc}${vlabels[i]}concat=n=2:v=1:a=0,fps=${fps}${vo}`, `${aAcc}${alabels[i]}concat=n=2:v=0:a=1${ao}`);
          accDur += durs[i];
        } else { // crossfade vidéo + audio, borné à la durée des plans
          const offset = Math.max(0, accDur - ti);
          af.push(`${vAcc}${vlabels[i]}xfade=transition=${name}:duration=${ti.toFixed(3)}:offset=${offset.toFixed(3)}${vo}`, `${aAcc}${alabels[i]}acrossfade=d=${ti.toFixed(3)}${ao}`);
          accDur += durs[i] - ti;
        }
        vAcc = vo; aAcc = ao;
      }
      af.push(`${vAcc}null[vasm]`, `${aAcc}anull[aasm]`);
      return af;
    };

    // Colorimétrie globale (après assemblage, avant captions).
    // Grade appliqué PAR PLAN dans la boucle (seg.grade ?? plan.grade), plus
    // globalement → un plan peut être assombri indépendamment des autres.
    const gradeFilters: string[] = [];
    const gbase = "vasm";

    // Captions (chantier 3 : animées) : PNG sharp + overlay chaînés depuis gbase.
    // Pour les anims temporelles, l'image est BOUCLÉE (-loop 1 -t vidDur) → les
    // filtres peuvent utiliser le temps absolu (fade/slide/typewriter). Les anims
    // par mot (wordByWord/karaoke) génèrent plusieurs PNG timés.
    const captionFilters: string[] = [];
    let last = gbase;
    // Une caption est valide si elle a un `text` OU au moins un `span` non vide
    // (captions « designées » multicolore/multi-police fournies uniquement en spans).
    const caps = (plan.captions ?? []).slice(0, MAX_CAPTIONS).filter(
      (c) => c?.text?.trim() || (Array.isArray(c?.spans) && c!.spans!.some((s) => s && typeof s.text === "string" && s.text.trim())),
    );
    const planEmoji: EmojiStyle = plan.emojiStyle === "flat" || plan.emojiStyle === "3d" ? plan.emojiStyle : "apple";
    const vidDur = totalVideoDur();
    // ── B2 : les captions deviennent une liste d'OPS appliquées en PASSES
    // dédiées APRÈS l'assemblage (le graphe principal reste aux segments).
    // `between(t,…)` est inclusif aux DEUX bornes : si la fin d'une caption == le
    // début de la suivante, les deux se dessinent sur la frame commune (chevauchement
    // visible). Avec trim=true on termine 1 frame AVANT. On garde trim=false pour les
    // fenêtres internes du wordByWord (PNG cumulatifs qui se recouvrent → aucun
    // artefact, et couper y créerait un flicker).
    const frameEps = 1 / fps;
    type CapOp = {
      png: string;
      st: number; en: number;
      posExpr: string;                              // "0:0" ou expression x/y
      trim: boolean;                                // coupe 1 frame avant `en`
      loop: boolean;                                // input bouclé -loop 1 -t vidDur (anims temporelles)
      anim?: (src: string, out: string) => string;  // filtre propre à l'op (fade/geq…)
    };
    const capOps: CapOp[] = [];
    const pushOp = (png: string, st: number, en: number, opts?: Partial<Pick<CapOp, "posExpr" | "trim" | "loop" | "anim">>) =>
      capOps.push({ png, st, en, posExpr: opts?.posExpr ?? "0:0", trim: opts?.trim ?? true, loop: opts?.loop ?? false, anim: opts?.anim });
    // Découpe le texte en mots avec timing (fournis, sinon répartis sur [st,en]).
    // Chaque mot PORTE son style éventuel (color depuis words[], color/font/italic/
    // weight depuis les spans) → les anims par mot composent avec les captions designées.
    // br = retour à la ligne TAPÉ après ce mot (conservé à travers l'anim mot à mot / karaoké).
    type WordTok = { text: string; start: number; end: number; br?: boolean; color?: string; font?: CaptionFont; italic?: boolean; weight?: number; fontSize?: number };
    const tokensOf = (txt: string) => txt.trim().split(/\r?\n/).flatMap((para) => {
      const ws = para.trim().split(/\s+/).filter(Boolean);
      return ws.map((t, i) => ({ text: t, br: i === ws.length - 1 || undefined }));
    });
    const wordTiming = (c: EditCaption, st: number, en: number): WordTok[] => {
      if (Array.isArray(c.words) && c.words.length && c.words.every((w) => w && typeof w.text === "string")) {
        return c.words.slice(0, 16).map((w) => ({ text: w.text, start: num(w.start, st), end: num(w.end, en), color: typeof w.color === "string" ? w.color : undefined }));
      }
      // Tokens depuis text OU spans (chaque token hérite du style de son span).
      const toks: Omit<WordTok, "start" | "end">[] = c.text?.trim()
        ? tokensOf(c.text)
        : (c.spans ?? []).flatMap((s) => {
            // Dans un span, seul un \n tapé DANS le span compte (pas la fin du span).
            const tk = tokensOf(s?.text ?? "");
            return tk.map((t, i) => ({ ...t, br: (i < tk.length - 1 && t.br) || undefined, color: s.color, font: s.font, italic: s.italic, weight: s.weight, fontSize: s.fontSize }));
          });
      // Le dernier mot de tout le texte ne porte pas de saut.
      if (toks.length) toks[toks.length - 1] = { ...toks[toks.length - 1], br: undefined };
      const ws = toks.slice(0, 16);
      const span = Math.max(0.2, en - st) / Math.max(1, ws.length);
      return ws.map((t, i) => ({ ...t, start: st + i * span, end: st + (i + 1) * span }));
    };
    // Style par mot présent ? → l'anim rend via `spans` (couleur/police par mot).
    const wordsStyled = (wt: WordTok[]): boolean => wt.some((w) => w.color || w.font || w.italic || w.weight != null);
    const toSpans = (wt: WordTok[]): NonNullable<EditCaption["spans"]> =>
      wt.map((w, i) => ({ text: w.br && i < wt.length - 1 ? `${w.text}\n` : w.text, color: w.color, font: w.font, italic: w.italic, weight: w.weight, fontSize: w.fontSize }));
    const joinWords = (wt: WordTok[]) => wt.map((w, i) => w.text + (i === wt.length - 1 ? "" : w.br ? "\n" : " ")).join("");
    try {
      for (let k = 0; k < caps.length; k++) {
        const c = caps[k];
        const es: EmojiStyle = c.emojiStyle === "flat" || c.emojiStyle === "3d" || c.emojiStyle === "apple" ? c.emojiStyle : planEmoji;
        let anim = c.animation ?? "none";
        const st = num(c.startSec, 0), en = num(c.endSec, 3);
        const ad = clamp(num(c.animationDuration, 0.35), 0.05, 2);

        // Budget d'OPS (B2) : une caption par-mot qui dépasserait le plafond est
        // dégradée en statique, en RÉSERVANT une op pour chaque caption restante
        // → TOUTES les captions s'affichent (plus jamais de sous-titres qui
        // s'arrêtent à 8 s pour cause de budget).
        const remainingCaps = caps.length - k - 1;
        if (anim === "wordByWord" || anim === "karaoke") {
          const wc = wordTiming(c, st, en).length + (anim === "karaoke" ? 1 : 0);
          if (capOps.length + wc + remainingCaps > MAX_CAPTION_OPS) anim = "none";
        }

        // ── COMPTEUR ANIMÉ : nombre qui défile de from → to sur [st,en], easeOut
        // (file vite, se pose sur la valeur finale). Rendu comme wordByWord : une
        // image par étape, étapes DÉDUPLIQUÉES après arrondi. Budget serré →
        // moins d'étapes ; à 1 seule, valeur finale statique.
        if (c.counter && Number.isFinite(Number(c.counter.from)) && Number.isFinite(Number(c.counter.to))) {
          const from = Number(c.counter.from), to = Number(c.counter.to);
          const dec = clamp(Math.round(num(c.counter.decimals, 0)), 0, 3);
          const pre = typeof c.counter.prefix === "string" ? c.counter.prefix : "";
          const suf = typeof c.counter.suffix === "string" ? c.counter.suffix : "";
          const fmt = (v: number) => {
            const [int, fr] = v.toFixed(dec).split(".");
            // Espace fine INSÉCABLE (U+202F) et non une espace ordinaire : le
            // découpage en lignes coupe aux espaces, et « 10 000 € » se
            // retrouvait à cheval sur deux lignes — « 10 » en fin de ligne,
            // « 000 € » au début de la suivante. Un nombre ne se coupe pas.
            const g = int.replace(/^(-?)(\d+)/, (_, sg, ds) => sg + ds.replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f"));
            return pre + (fr ? `${g},${fr}` : g) + suf;
          };
          const steps = Math.max(1, Math.min(14, MAX_CAPTION_OPS - capOps.length - remainingCaps));
          const ease = (p: number) => 1 - Math.pow(1 - p, 3); // easeOutCubic
          const labels: string[] = [], times: number[] = [];
          for (let i = 0; i < steps; i++) {
            const p = steps === 1 ? 1 : i / (steps - 1);
            const label = fmt(from + (to - from) * ease(p));
            if (!labels.length || labels[labels.length - 1] !== label) { labels.push(label); times.push(st + p * (en - st)); }
          }
          times[0] = st;
          for (let i = 0; i < labels.length; i++) {
            const png = path.join(dir, `cap${k}_ctr${i}.png`);
            await captionPng({ ...c, text: labels[i], spans: undefined, words: undefined }, W, H, png, es);
            const isLast = i === labels.length - 1;
            pushOp(png, times[i], isLast ? en : times[i + 1], { trim: isLast });
          }
          continue;
        }

        if (anim === "wordByWord") {
          const wt = wordTiming(c, st, en);
          const styled = wordsStyled(wt);
          for (let wi = 0; wi < wt.length; wi++) {
            const png = path.join(dir, `cap${k}_w${wi}.png`);
            const cum = wt.slice(0, wi + 1);
            // styled → rendu par spans CUMULATIFS (couleur/police par mot conservées) ;
            // sinon chemin texte inchangé. Dans les deux cas les spans du plan sont
            // remplacés (des spans statiques figeraient le texte complet à chaque frame).
            await captionPng(
              { ...c, text: joinWords(cum), spans: styled ? toSpans(cum) : undefined },
              W, H, png, es,
            );
            const isLast = wi === wt.length - 1;
            // 1er mot dès le DÉBUT de la caption (avant : caché jusqu'à son timecode
            // voix). Fenêtres internes contiguës (trim=false) ; seule la dernière est
            // coupée d'une frame pour ne pas chevaucher la caption suivante.
            const wStart = wi === 0 ? st : wt[wi].start;
            pushOp(png, wStart, isLast ? en : wt[wi + 1].start, { trim: isLast });
          }
        } else if (anim === "karaoke") {
          const wt = wordTiming(c, st, en);
          const hlC = hex(c.highlightColor, "#ffd400");
          // styled → base ET calques de surlignage rendus depuis les MÊMES spans
          // (mots colorés statiques + mot actif surligné : les indices s'alignent).
          const ck: EditCaption = wordsStyled(wt) ? { ...c, spans: toSpans(wt) } : c;
          const base = path.join(dir, `cap${k}_base.png`);
          await captionPng(ck, W, H, base, es);
          pushOp(base, st, en);                                        // texte complet, tout le temps
          for (let wi = 0; wi < wt.length; wi++) {
            const png = path.join(dir, `cap${k}_hl${wi}.png`);
            await captionPng(ck, W, H, png, es, wi, hlC);              // mot wi surligné
            pushOp(png, wt[wi].start, wt[wi].end);                     // par-dessus, pendant le mot
          }
        } else {
          const png = path.join(dir, `cap${k}.png`);
          await captionPng(c, W, H, png, es);
          // ── SORTIE (exitAnimation) : disparition à `en` — fade/pop = fondu,
          // slideUp/slideDown = glissement fondu. Même règle de bornage que
          // l'entrée : la sortie ne démarre JAMAIS avant la fin de l'entrée
          // (sinon texte gris translucide sur caption courte) ; sans place,
          // pas de sortie du tout (coupe nette à `en`).
          const exitName = c.exitAnimation === "fade" || c.exitAnimation === "pop" || c.exitAnimation === "slideUp" || c.exitAnimation === "slideDown" ? c.exitAnimation : "none";
          if (anim === "none" && exitName === "none") { pushOp(png, st, en); continue; }
          // Anims temporelles : image bouclée → filtres à temps absolu.
          const inD = anim === "none" ? 0 : anim === "pop" ? Math.min(ad, 0.18) : ad;
          const inEnd = st + inD;
          // Durée de sortie : exitDuration si sortie explicite (pop = rapide par
          // défaut), sinon l'auto fondu de sortie historique de fade/pop (= ad).
          const autoOut = anim === "fade" || anim === "pop";
          const xdReq = exitName !== "none" ? clamp(num(c.exitDuration, exitName === "pop" ? 0.18 : 0.35), 0.05, 2) : autoOut ? ad : 0;
          const outD = xdReq > 0 ? Math.min(xdReq, Math.max(0, en - inEnd - 0.04)) : 0;
          const outSt = Math.max(inEnd + 0.02, en - outD);
          const outFade = outD >= 0.05 ? `,fade=t=out:st=${outSt.toFixed(2)}:d=${outD.toFixed(2)}:alpha=1` : "";
          // Glissement de sortie : offset vertical croissant sur [outSt,en].
          const slideOff = Math.round(H * 0.05);
          const exitY = (exitName === "slideUp" || exitName === "slideDown") && outD >= 0.05
            ? `if(gt(t,${outSt.toFixed(2)}),${exitName === "slideUp" ? "-" : ""}((t-${outSt.toFixed(2)})/${outD.toFixed(2)})*${slideOff},0)`
            : "0";
          const posExpr = exitY === "0" ? "0:0" : `x=0:y='${exitY}'`;
          if (anim === "none") {
            pushOp(png, st, en, { posExpr, loop: true, anim: (src, out) => `[${src}]format=rgba${outFade}[${out}]` });
          } else if (anim === "fade" || anim === "pop") {
            pushOp(png, st, en, { posExpr, loop: true, anim: (src, out) => `[${src}]format=rgba,fade=t=in:st=${st.toFixed(2)}:d=${inD.toFixed(2)}:alpha=1${outFade}[${out}]` });
          } else if (anim === "typewriter") {
            // Révélation gauche→droite : on masque l'alpha des pixels à droite du
            // seuil mobile (taille de sortie constante, contrairement à crop). geq.
            pushOp(png, st, en, { posExpr, loop: true, anim: (src, out) => `[${src}]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(X,W*min(1,max(0,(T-${st.toFixed(2)})/${ad.toFixed(2)}))),alpha(X,Y),0)'${outFade}[${out}]` });
          } else { // slideUp (entrée) — l'offset d'entrée se combine avec la sortie
            pushOp(png, st, en, {
              posExpr: `x=0:y='if(between(t,${st.toFixed(2)},${(st + ad).toFixed(2)}),(1-(t-${st.toFixed(2)})/${ad.toFixed(2)})*${slideOff},${exitY})'`,
              loop: true,
              anim: (src, out) => `[${src}]format=rgba,fade=t=in:st=${st.toFixed(2)}:d=${ad.toFixed(2)}:alpha=1${outFade}[${out}]`,
            });
          }
        }
      }
    } catch (e) {
      console.warn("[ai-editor/render] captions ignorées:", (e as Error)?.message);
      last = gbase;
    }
    const voutFilter = `[${last}]null[vout]`;

    // ── PISTES SONORES (multipiste) : musique, voix off, bruitages — chacune
    // posée à son instant du montage (atSec), mixée par-dessus le son des
    // plans ou en remplacement sur SA fenêtre. `audio` (historique) = 1 piste.
    const audioFilters: string[] = [];
    let audioMap = "[aasm]";
    const reqTracks = planAudioTracks(plan);
    if (reqTracks.length) {
      if (reqTracks.length > MAX_AUDIO_TRACKS) renderNotes.push(`${reqTracks.length} pistes audio demandées : seules les ${MAX_AUDIO_TRACKS} premières sont mixées.`);
      // UN décodeur par FICHIER, pas par piste : 10 clics du même bruitage =
      // 1 entrée ffmpeg splittée, pas 10 (budget d'entrées, cf. MAX_FFMPEG_INPUTS).
      const fileInput = new Map<string, { inIdx: number; dur: number }>();
      const resolved: ResolvedAudioTrack[] = [];
      for (const [k, t] of reqTracks.slice(0, MAX_AUDIO_TRACKS).entries()) {
        const tmat = project.materials.find((m) => m.id === t.materialId);
        const label = `piste audio ${k + 1}${tmat ? ` (${tmat.name})` : ""}`;
        if (!tmat) { renderNotes.push(`${label} ignorée : matière introuvable « ${t.materialId} » (utilise un id de list_material).`); continue; }
        if (tmat.kind === "image") { renderNotes.push(`${label} ignorée : c'est une image, pas un son.`); continue; }
        const tabs = materialAbsPath(userId, projectId, tmat.storedName);
        let fi = fileInput.get(tabs);
        if (!fi) {
          let probe: { dur: number; hasAudio: boolean } | null = null;
          try { await fs.access(tabs); probe = await probeAV(tabs); } catch { probe = null; }
          if (!probe) { renderNotes.push(`${label} ignorée : fichier manquant sur le serveur.`); continue; }
          if (!probe.hasAudio) { renderNotes.push(`${label} ignorée : ce fichier n'a pas de piste son.`); continue; }
          const inIdx = inputs.reduce((n, a) => (a === "-i" ? n + 1 : n), 0);
          inputs.push("-i", tabs);
          fi = { inIdx, dur: probe.dur };
          fileInput.set(tabs, fi);
        }
        resolved.push({ track: t, inIdx: fi.inIdx, srcDur: fi.dur, label });
      }
      const mix = audioMixFilters("[aasm]", resolved, totalVideoDur());
      audioFilters.push(...mix.filters);
      audioMap = mix.map;
      renderNotes.push(...mix.notes);
    }

    const buildArgs = (useTrans: boolean): string[] => [
      "-y", "-hide_banner", "-loglevel", "error",
      ...inputs,
      "-filter_complex", [...filters, ...assemble(useTrans), ...gradeFilters, ...captionFilters, voutFilter, ...audioFilters].join(";"),
      "-map", "[vout]", "-map", audioMap,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
      "-r", String(fps), ...colorArgs,
      "-c:a", "aac", "-b:a", "128k",
      "-movflags", "+faststart",
      outPath,
    ];

    // Classe un filtre en AUDIO d'après ses labels de sortie (tous préfixés 'a') ou
    // un puits audio. Sert à découper le graphe en une passe vidéo + une passe audio.
    const isAudioFilter = (f: string): boolean => {
      const m = f.match(/((?:\[[A-Za-z0-9_]+\])+)\s*$/);
      if (m) return (m[1].match(/\[([A-Za-z0-9_]+)\]/g) || []).every((s) => s[1] === "a");
      return /anullsink|asink/.test(f); // puits audio (mode replace)
    };
    // TWO-PASS (transitions) : sur ffmpeg 4.4, faire tourner un xfade (vidéo) ET un
    // acrossfade (audio) DANS LE MÊME graphe provoque un interblocage d'ordonnancement
    // → la 2e entrée du xfade n'est jamais alimentée et la vidéo est tronquée à
    // l'offset (audio OK). Correctif robuste : rendre la vidéo et l'audio en 2 passes
    // séparées puis muxer (copie). Le chemin CUT (concat unique v+a) reste en 1 passe.
    const outV = path.join(dir, "v_only.mp4"), outA = path.join(dir, "a_only.m4a");
    const videoArgs = (): string[] => [
      "-y", "-hide_banner", "-loglevel", "error", ...inputs,
      "-filter_complex", [...filters.filter((f) => !isAudioFilter(f)), ...assemble(true).filter((f) => !isAudioFilter(f)), ...gradeFilters, ...captionFilters, voutFilter].join(";"),
      "-map", "[vout]", "-an",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-r", String(fps), ...colorArgs, outV,
    ];
    const audioArgs = (): string[] => [
      "-y", "-hide_banner", "-loglevel", "error", ...inputs,
      "-filter_complex", [...filters.filter(isAudioFilter), ...assemble(true).filter(isAudioFilter), ...audioFilters].join(";"),
      "-map", audioMap, "-vn", "-c:a", "aac", "-b:a", "128k", outA,
    ];
    const muxArgs = (): string[] => [
      "-y", "-hide_banner", "-loglevel", "error", "-i", outV, "-i", outA,
      "-c", "copy", "-map", "0:v:0", "-map", "1:a:0", "-movflags", "+faststart", outPath,
    ];

    if (overDeadline()) return deadlineFail("préparation des plans");
    if (aborted()) return abortFail();
    let code = 0, stderr = "";
    if (wantTransitions) {
      const rv = await runFFmpeg(ffThreaded(videoArgs()), ffBudget(), 64_000, extra?.signal);
      const ra = rv.code === 0 ? await runFFmpeg(ffThreaded(audioArgs()), ffBudget(), 64_000, extra?.signal) : rv;
      const rm = ra.code === 0 ? await runFFmpeg(ffThreaded(muxArgs()), ffBudget(5 * 60 * 1000), 64_000, extra?.signal) : ra;
      code = rm.code; stderr = rm.stderr;
      if (code !== 0) {
        console.warn("[ai-editor/render] two-pass transitions échouée → repli sur cut ·", ffCause(stderr));
        ({ code, stderr } = await runFFmpeg(ffThreaded(buildArgs(false)), ffBudget(), 64_000, extra?.signal));
      }
    } else {
      ({ code, stderr } = await runFFmpeg(ffThreaded(buildArgs(false)), ffBudget(), 64_000, extra?.signal));
    }
    if (code !== 0) {
      // stderr peut être VIDE (kill/OOM/timeout) → un message « Rendu FFmpeg
      // échoué : » sans rien après n'aide personne. On donne toujours de quoi
      // agir : code de sortie, durée écoulée, taille du plan.
      const why = stderr.trim() ? ffCause(stderr, 4) : `aucune sortie d'erreur (code ${code}) — probable manque de mémoire ou processus tué`;
      return { error: `Rendu FFmpeg échoué : ${why} [${segs.length} plan(s), ${(elapsed() / 1000).toFixed(0)}s écoulées]` };
    }

    // ── B2 · PASSES CAPTIONS : les ops s'appliquent sur la vidéo ASSEMBLÉE, par
    // chunks de 28 entrées (28 PNG + 1 vidéo = 29, loin du seuil d'EAGAIN). La
    // timeline de la vidéo assemblée EST celle des captions (temps absolus) →
    // les fenêtres/anims restent identiques. Audio recopié tel quel (-c:a copy,
    // aucune perte). Chaque passe ré-encode la vidéo (crf 19, perte invisible).
    console.log(`[ai-editor/render] montage assemblé en ${(elapsed() / 1000).toFixed(1)}s · ${segs.length} plan(s) · ${capOps.length} op(s) caption`);
    if (capOps.length) {
      const CHUNK = 28;
      let curVideo = outPath;
      for (let c0 = 0; c0 < capOps.length; c0 += CHUNK) {
        // Contrôles À CHAQUE passe : ils n'étaient faits qu'AVANT la boucle, et
        // 62 ops = 3 passes de ré-encodage complet — la deadline globale n'était
        // jamais revue une fois la boucle entamée.
        if (overDeadline()) return deadlineFail("incrustation des sous-titres");
        if (aborted()) return abortFail();
        const chunk = capOps.slice(c0, c0 + CHUNK);
        const passOut = path.join(dir, `cap_pass_${c0}.mp4`);
        const pargs = ["-y", "-hide_banner", "-loglevel", "error", "-i", curVideo];
        const pf: string[] = [];
        let lastL = "0:v";
        chunk.forEach((op, oi) => {
          if (op.loop) pargs.push("-loop", "1", "-t", vidDur.toFixed(3), "-i", op.png);
          else pargs.push("-i", op.png);
          let src = `${oi + 1}:v`;
          if (op.anim) { const fout = `cf${oi}`; pf.push(op.anim(src, fout)); src = fout; }
          const out = `cp${oi}`;
          const enEff = op.trim ? Math.max(op.st + 0.001, op.en - frameEps) : op.en;
          pf.push(`[${lastL}][${src}]overlay=${op.posExpr}:enable='between(t,${op.st.toFixed(2)},${enEff.toFixed(2)})'[${out}]`);
          lastL = out;
        });
        pf.push(`[${lastL}]format=yuv420p[vcap]`);
        pargs.push(
          "-filter_complex", pf.join(";"),
          "-map", "[vcap]", "-map", "0:a?",
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-r", String(fps), ...colorArgs,
          "-c:a", "copy", "-movflags", "+faststart",
          passOut,
        );
        const pr = await runFFmpeg(ffThreaded(pargs), ffBudget(), 64_000, extra?.signal);
        if (pr.code !== 0) return { error: `Rendu des sous-titres échoué (passe ${Math.floor(c0 / CHUNK) + 1}) : ${pr.stderr.slice(-200)}` };
        curVideo = passOut;
      }
      if (curVideo !== outPath) await fs.copyFile(curVideo, outPath);
    }

    // ── C · FINITION (Fast Edit) : qualité d'export + anti-détection IA, en
    // UNE passe sur le montage fini. Rien demandé → aucune passe (zéro coût).
    if (plan.export) {
      if (aborted()) return abortFail();
      const fin = await finishExport(outPath, plan.export, { W, H, fps, colorArgs, dir, signal: extra?.signal, budgetMs: (big) => Math.max(big ? 300_000 : 120_000, ffBudget()) });
      if (aborted()) return abortFail();
      if (fin) renderNotes.push(fin);
    }

    const { dur: outDur } = await probeAV(outPath);

    let poster: string | null = null;
    try {
      const r = await runFFmpeg(ffThreaded(["-y", "-hide_banner", "-loglevel", "error", "-ss", "0.5", "-i", outPath, "-frames:v", "1", "-vf", "scale=480:-2", posterPath]), 30_000);
      if (r.code === 0) {
        const buf = await fs.readFile(posterPath);
        if (buf.length) poster = `data:image/jpeg;base64,${buf.toString("base64")}`;
      }
    } catch { /* poster best-effort */ }

    // Les vignettes de contrôle sont un CONFORT : une variante rendue ne doit
    // JAMAIS être perdue parce qu'une miniature a échoué/timeout (c'est arrivé
    // en prod : « ffmpeg timeout après 20s » remontait en exception et jetait
    // tout le rendu). Échec → on renvoie la variante sans images.
    let keyframes: OutKeyframe[] = [];
    try {
      // Événements déclarés d'abord (transitions, punchs, secousses, overlays,
      // captions), bornés à la durée réelle et dédoublonnés à 0,2 s près. Plafond
      // à 8 : au-delà, le coût de seek dépasse l'utilité. Aucun événement (montage
      // en coupes sèches sans effet) → intervalle régulier, comme avant.
      const uniq: number[] = [];
      for (const t of eventTimes.filter((x) => Number.isFinite(x) && x > 0.05 && x < outDur - 0.05).sort((a, b) => a - b)) {
        if (!uniq.length || t - uniq[uniq.length - 1] > 0.2) uniq.push(Math.round(t * 100) / 100);
      }
      const picked = uniq.length > 8
        ? Array.from({ length: 8 }, (_, k) => uniq[Math.round(k * (uniq.length - 1) / 7)])
        : uniq;
      keyframes = picked.length
        ? await extractKeyframesAt(outPath, picked, dir)
        : await extractKeyframes(outPath, outDur, dir, 5);
      if (picked.length) console.log(`[ai-editor/render] vignettes sur ${picked.length} événement(s) déclaré(s) : ${picked.join(", ")}s`);
    } catch (e) {
      console.warn("[ai-editor/render] keyframes de contrôle indisponibles (variante conservée) :", (e as Error)?.message);
    }

    console.log(`[ai-editor/render] variante rendue en ${(elapsed() / 1000).toFixed(1)}s · ${outDur.toFixed(1)}s de vidéo`);
    // ── INVARIANT DE DURÉE (filet de sécurité) ────────────────────────────────
    // Le fichier rendu DOIT durer ce que le plan prévoit. Un écart énorme = le
    // filtergraph ne fait pas ce qu'on croit (ex. une régression de découpage a
    // produit 993 s au lieu de 49 s en prod, sans que le plafond de 90 s ne se
    // déclenche : il ne contrôlait que la durée PLANIFIÉE, pas le résultat).
    // On échoue bruyamment avec les deux chiffres plutôt que de livrer ça.
    if (plannedDur > 0.5 && outDur > plannedDur * 1.5 + 2) {
      // DIAGNOSTIC COMPLET dans le message : sans ça on corrige à l'aveugle
      // (le même symptôme peut venir du chemin mutualisé, du chemin simple, ou
      // d'un binaire ffmpeg différent de celui testé en local).
      const ffv = await ffmpegVersion();
      const detail = segs.slice(0, 4).map((sg, k) => `#${k} ${num(sg.startSec, 0)}→${sg.endSec ?? "?"} (len ${durs[k]?.toFixed(2) ?? "?"})`).join(" · ");
      return cleanFail(
        `Incohérence de rendu : la vidéo produite fait ${outDur.toFixed(1)}s alors que le plan en prévoit ${plannedDur.toFixed(1)}s. ` +
        `Rendu refusé (bug de découpage). DIAGNOSTIC À RENVOYER TEL QUEL : moteur ${ENGINE_BUILD} · ffmpeg ${ffv} · ` +
        `mutualisation ${useSharing ? `OUI (${sharedVideo.size} fichier(s))` : "NON"} · segments=${segs.length} · captions=${caps.length} · ${detail}`,
      );
    }
    const durationSec = Math.round(outDur * 100) / 100;
    const variant = await addVariant(userId, projectId, { srcPath: outPath, poster, label: plan.label, plan: plan as unknown as Record<string, unknown>, durationSec, derivedFrom: extra?.derivedFrom });
    if (!variant) return { error: "Enregistrement de la variante échoué." };
    if (renderNotes.length) console.warn(`[ai-editor/render] ${renderNotes.length} ajustement(s) : ${renderNotes.join(" | ")}`);
    return { variant, keyframes, durationSec, notes: renderNotes };
  } catch (e) {
    // Annulation demandée en plein encodage : runFFmpeg rejette « rendu annulé ».
    // Ce n'est pas un échec — message dédié, sans le préfixe « Rendu échoué ».
    if (aborted()) return { error: "Rendu annulé à ta demande — créneau libéré, rien n'est facturé." };
    console.error("[ai-editor/render] renderVariant exception:", e);
    return { error: `Rendu échoué : ${(e as Error)?.message?.slice(0, 240) ?? "erreur interne"}` };
  } finally {
    releaseRenderSlot();
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Passe de FINITION d'un montage (Fast Edit) — voir EditExport.
 *  · Qualité : la toile (1080 de petit côté) est mise à l'échelle 720p ou 4K
 *    (lanczos), comme l'export CapCut : une source moins nette est agrandie.
 *  · Anti-détection IA : même recette que le module Détection IA (cleanVideo) —
 *    forme aléatoire en mouvement à 0,2–1 % d'opacité, métadonnées effacées,
 *    pas de signature « Lavc libx264 » dans le fichier.
 *  Remplace `outPath` en place. Échec → le montage d'origine est GARDÉ (jamais
 *  perdu pour une finition) et une note est renvoyée. */
async function finishExport(
  outPath: string, exp: EditExport,
  o: { W: number; H: number; fps: number; colorArgs: string[]; dir: string; signal?: AbortSignal; budgetMs: (big: boolean) => number },
): Promise<string | null> {
  const edge = EXPORT_SHORT_EDGES.includes(exp.shortEdge as 720) ? (exp.shortEdge as number) : 1080;
  const f = edge / Math.min(o.W, o.H);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  const tw = even(o.W * f), th = even(o.H * f);
  const rescale = tw !== o.W || th !== o.H;
  const aiMask = exp.aiMask === true;
  if (!rescale && !aiMask) return null;
  const big = edge > 1080;

  const base: string[] = [];
  if (rescale) base.push(`scale=${tw}:${th}:flags=lanczos`);
  base.push("format=yuv420p");
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", outPath];
  const prep = aiMask ? await prepareCounterWatermark(o.dir).catch(() => null) : null;
  if (aiMask && !prep) return "Anti-détection IA indisponible sur ce montage (formes non générées).";
  if (prep) {
    args.push("-filter_complex", buildOverlayFilterComplex(base, [resolveWatermarkOverlay(prep, tw)]), "-map", "[vout]", "-map", "0:a?");
  } else {
    args.push("-map", "0:v:0", "-map", "0:a?", "-vf", base.join(","));
  }
  args.push(
    // 4K : superfast (≈ 2× plus rapide) pour tenir dans le créneau de rendu ;
    // le crf garde la qualité, seul le poids augmente un peu.
    "-c:v", "libx264", "-preset", big ? "superfast" : "veryfast", "-crf", big ? "20" : "19", "-pix_fmt", "yuv420p", "-r", String(o.fps), ...o.colorArgs,
    // Anti-IA : le son est ré-encodé en « bitexact » (l'encodeur AAC écrit
    // sinon « Lavc… » dans le flux audio lui-même). Sinon : copié tel quel.
    ...(aiMask ? ["-c:a", "aac", "-b:a", "192k"] : ["-c:a", "copy"]), "-movflags", "+faststart",
  );
  // x264 écrit sa version et ses réglages dans le flux (SEI « x264 - core … ») :
  // retiré avec le reste des signatures (voir cleanOutputArgs).
  if (aiMask) args.push(...cleanOutputArgs());
  const tmpOut = path.join(o.dir, "export_final.mp4");
  args.push(tmpOut);
  const t0 = Date.now();
  const r = await runFFmpeg(ffThreaded(args), o.budgetMs(big), 64_000, o.signal).catch((e) => ({ code: 1, stderr: String((e as Error)?.message ?? e) }));
  if (r.code !== 0) {
    if (o.signal?.aborted) return null;
    console.warn("[ai-editor/render] finition d'export échouée → montage gardé tel quel ·", ffCause(r.stderr));
    return `Finition (${rescale ? `${edge}p` : ""}${rescale && aiMask ? " + " : ""}${aiMask ? "anti-détection IA" : ""}) échouée : montage livré sans.`;
  }
  await fs.rename(tmpOut, outPath).catch(async () => { await fs.copyFile(tmpOut, outPath); });
  console.log(`[ai-editor/render] finition ${tw}×${th}${aiMask ? " + anti-IA" : ""} en ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  return null;
}

/** Arguments « sans signature » communs (anti-détection IA et exports) :
 *  métadonnées effacées, aucune trace « Lavf/Lavc », SEI x264 retiré. */
function cleanOutputArgs(): string[] {
  return [
    "-map_metadata", "-1", "-map_chapters", "-1",
    "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact",
    "-metadata:s:v:0", "encoder=H.264", "-metadata:s:v:0", "vendor_id=",
    "-bsf:v", "filter_units=remove_types=6",
  ];
}

/** Export d'une vidéo FINIE dans une autre qualité (choix au téléchargement,
 *  comme CapCut) : petit côté → 720 / 1080 / 2160 (lanczos), étiquettes de
 *  couleur conservées, fichier « sans signature ». Passe par le budget CPU
 *  commun (voie encode). Renvoie une erreur lisible, ou null si c'est bon. */
export async function exportVideoAt(src: string, dest: string, shortEdge: number, signal?: AbortSignal): Promise<string | null> {
  const edge = EXPORT_SHORT_EDGES.includes(shortEdge as 720) ? shortEdge : 1080;
  const color = await probeColor(src).catch(() => null);
  const big = edge > 1080;
  const tmp = `${dest}.part.mp4`;
  const args = [
    "-y", "-hide_banner", "-loglevel", "error", "-i", src,
    "-map", "0:v:0", "-map", "0:a?",
    // Petit côté = edge, l'autre suit le format (dimension paire).
    "-vf", `scale='if(lte(iw,ih),${edge},-2)':'if(lte(iw,ih),-2,${edge})':flags=lanczos,format=yuv420p`,
    "-c:v", "libx264", "-preset", big ? "superfast" : "veryfast", "-crf", big ? "20" : "19", "-pix_fmt", "yuv420p", ...colorTagArgs(color),
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
    ...cleanOutputArgs(),
    tmp,
  ];
  await acquireHeavySlot("encode", signal);
  try {
    const r = await runFFmpeg(ffThreaded(args), big ? 15 * 60_000 : 8 * 60_000, 64_000, signal).catch((e) => ({ code: 1, stderr: String((e as Error)?.message ?? e) }));
    if (r.code !== 0) { await fs.rm(tmp, { force: true }).catch(() => {}); return `Conversion ${edge}p échouée : ${ffCause(r.stderr)}`; }
    await fs.rename(tmp, dest);
    return null;
  } finally {
    releaseHeavySlot("encode");
  }
}

/* ── COULEUR DE LA SOURCE (HDR iPhone) ───────────────────────────────────────
   Les rushs iPhone récents sont en BT.2020 + HLG (HDR). Ré-encodés sans leurs
   ÉTIQUETTES de couleur, ils sont relus comme du BT.709 : image délavée,
   désaturée, contraste écrasé — exactement l'écart constaté entre la source et
   le montage. Le module de duplication convertit proprement en SDR grâce à
   `zscale`… ABSENT du binaire ffmpeg de l'éditeur (vérifié : `colorspace` ne
   sait pas lire le HLG non plus). On PRÉSERVE donc les étiquettes d'origine à
   chaque ré-encodage : le rendu s'affiche comme le rush du user. */
export type SrcColor = { space: string; primaries: string; trc: string; range: string; isHDR: boolean };
async function probeColor(p: string): Promise<SrcColor | null> {
  try {
    const { stderr } = await runFFmpeg(ffThreaded(["-hide_banner", "-i", p]), 20_000, 64_000);
    const v = stderr.split("\n").find((l) => /Stream #.*Video:/.test(l)) ?? "";
    // Forme typique : « yuv420p10le(tv, bt2020nc/bt2020/arib-std-b67) »
    const m = v.match(/\(([^)]*(?:bt2020|bt709|smpte170m|arib-std-b67|smpte2084)[^)]*)\)/i);
    const parts = (m?.[1] ?? "").split(/[,/]/).map((x) => x.trim()).filter(Boolean);
    const pick = (re: RegExp) => parts.find((x) => re.test(x)) ?? "";
    const range = pick(/^(tv|pc|limited|full)$/i) || "tv";
    const space = pick(/^(bt2020nc|bt2020c|bt709|smpte170m|bt470bg)$/i);
    const primaries = parts.filter((x) => /^(bt2020|bt709|smpte170m|bt470bg)$/i.test(x))[1] ?? (space === "bt2020nc" ? "bt2020" : "");
    const trc = pick(/^(arib-std-b67|smpte2084|bt709|smpte170m|bt470bg|iec61966-2-1)$/i);
    const is10 = /yuv4\d\dp10|p010/.test(v);
    const isHEVC = /hevc|h265/i.test(v);
    const isHDR = /bt2020/i.test(space) || /bt2020/i.test(primaries) || /arib-std-b67|smpte2084/i.test(trc) || (is10 && isHEVC);
    if (!space && !primaries && !trc) return null;
    return { space, primaries, trc, range: /full|pc/i.test(range) ? "pc" : "tv", isHDR };
  } catch { return null; }
}
/* ── Conversion HDR → SDR (proxy mis en cache) ───────────────────────────────
   PRÉSERVER les étiquettes HDR ne suffit pas : un rush HLG lu par un navigateur
   (le lecteur de DuupFlow) ou par une plateforme qui ignore le HDR reste
   DÉLAVÉ à l'écran — le symptôme que le user constate. Le module de duplication
   a résolu ce même problème en CONVERTISSANT réellement en SDR (zscale +
   tonemap). Ce filtre est absent du ffmpeg npm de l'éditeur, mais présent dans
   le ffmpeg SYSTÈME que la duplication utilise en prod. On le cherche donc, et
   on fabrique UNE FOIS un proxy SDR à côté du rush (réutilisé ensuite).
   Aucun binaire adapté → on retombe sur le comportement actuel (étiquettes
   préservées) : jamais pire qu'avant. */
/** Petit côté maximal du proxy SDR. La sortie fait au plus 1080 de petit côté
 *  (canvas 1080×1920 / 1080×1080 / 1920×1080) : tonemapper en 4K PUIS réduire,
 *  c'est 4× le travail pour rien — mesuré en prod : 409 s pour 29 s de 4K.
 *  On RÉDUIT D'ABORD, on tonemappe ensuite. */
const PROXY_SHORT_EDGE = Math.max(480, parseInt(process.env.AI_EDITOR_PROXY_SHORT_EDGE ?? "1080", 10));
/** Réduction SEULE (rush déjà SDR, juste surdimensionné) : même plafond que la
 *  conversion HDR. Un 4K pour une sortie 1080p, c'est 4× de pixels transportés
 *  à CHAQUE rendu — on le paie une fois, à l'upload. */
const DOWNSCALE_FILTER = `scale=w='if(gt(iw\\,ih)\\,-2\\,min(iw\\,${PROXY_SHORT_EDGE}))':h='if(gt(iw\\,ih)\\,min(ih\\,${PROXY_SHORT_EDGE})\\,-2)',format=yuv420p`;
/* ── HDR → SDR : DEUX courbes, pas une ──────────────────────────────────────
   ⛔ RÉGRESSION PROD (2 jours de couleurs fausses). On tonemappait TOUT avec
   `hable`, y compris le HLG des iPhone. Mesuré le 14/08 sur six couleurs de
   référence, en aller-retour BT.709 → HLG → SDR (écart moyen sur 0-255) :

       chaîne                  écart moyen    dont le BLANC
       hable (l'ancienne)          51              98   ← « les blancs tirent au beige »
       mobius                      13              40
       conversion directe           4               0

   Le HLG est CONÇU rétro-compatible : sa plage utile tient dans le SDR, il se
   CONVERTIT (transfert + matrice + primaires). Le tonemap, lui, sert au PQ
   (smpte2084), qui dépasse réellement le SDR et doit être compressé — et là on
   prend `mobius`, mesuré 4× plus fidèle que `hable`. Appliquer une compression
   de dynamique à un signal qui n'en a pas besoin, c'est exactement ce qui
   écrasait les blancs et déviait les teintes. */
// ⚠ DOUBLE antislash obligatoire : dans un template JS, `\,` perd son antislash
// et sort en virgule nue — le séparateur de filtres de ffmpeg. Ce piège exact a
// déjà cassé les effets de vitesse en prod ; ici la chaîne s'en sortait par les
// quotes, mais on ne parie pas là-dessus d'un binaire à l'autre.
const SCALE_DOWN = `scale=w='if(gt(iw\\,ih)\\,-2\\,min(iw\\,${PROXY_SHORT_EDGE}))':h='if(gt(iw\\,ih)\\,min(ih\\,${PROXY_SHORT_EDGE})\\,-2)'`;

/** HDR → SDR, une seule chaîne pour HLG et PQ.
 *
 *  ⚠ `npl` (pic nominal, en nits) décide de TOUT, et il a fallu trois essais pour
 *  le régler — chacun validé sur une mire, chacun faux sur un vrai fichier.
 *  Mesures du 14/08/2026 sur un VRAI export iPhone (4K HLG, luminance moyenne de
 *  l'image de référence : 153) :
 *
 *      chaîne                     luminance    aspect
 *      conversion directe            212       écran cramé, illisible ← le bug signalé
 *      linéaire npl=100 + mobius     179       délavé
 *      linéaire npl=203 + mobius     160       NATUREL ✔
 *      linéaire npl=400 + mobius     136       assombri
 *      linéaire npl=1000 + mobius     99       nettement trop sombre
 *
 *  203 nits n'est pas un réglage au jugé : c'est le blanc de RÉFÉRENCE du HDR
 *  (ITU-R BT.2408), le niveau auquel une caméra expose le blanc diffus.
 *
 *  ⛔ Piège qui m'a eu DEUX fois : une mire encodée sans `npl` explicite l'est à
 *  100 nits, et sur elle une conversion fausse paraît parfaite. Toute fixture HDR
 *  doit être encodée au MÊME npl que celui utilisé ici, et le réglage doit être
 *  confirmé sur un vrai fichier caméra — une mire ne suffit pas. */
const HDR_FILTERS = [
  SCALE_DOWN,
  "zscale=t=linear:npl=203",    // blanc de référence HDR (BT.2408), PAS le défaut 100
  "format=gbrpf32le",            // flottant 32 bits pour un tonemap précis
  "zscale=p=bt709",              // primaires BT.2020 → BT.709, en lumière linéaire
  "tonemap=mobius:desat=0",      // mesuré 4× plus fidèle que `hable`
  "zscale=t=bt709:m=bt709:r=tv",
  "format=yuv420p",
].join(",");

/** HLG et PQ passent par la MÊME chaîne : la linéarisation lit la courbe réelle
 *  dans les métadonnées du fichier, et `npl=1000` est le pic nominal des deux. */
function hdrFiltersFor(_trc: string | undefined): string {
  return HDR_FILTERS;
}

/** Empreinte des chaînes de conversion, INCLUSE DANS LE NOM du proxy.
 *  ⛔ Le proxy était mis en cache sous `<fichier>.sdr.mp4`, sans marqueur de
 *  version : un proxy fabriqué par une ANCIENNE chaîne était réutilisé pour
 *  toujours. Corriger la conversion ne corrigeait donc RIEN pour les fichiers
 *  déjà importés — le user retestait et revoyait exactement les mêmes couleurs
 *  fausses, en croyant tester le correctif. Avec l'empreinte, toute modification
 *  des filtres invalide les proxies d'elle-même : impossible d'oublier. */
const PROXY_REV = createHash("sha1").update(HDR_FILTERS + DOWNSCALE_FILTER).digest("hex").slice(0, 6);

let _fullFf: string | null | undefined; // undefined = pas encore cherché
/** Cherche un ffmpeg capable de tonemapper (filtre zscale). null si aucun. */
async function ffmpegWithTonemap(): Promise<string | null> {
  if (_fullFf !== undefined) return _fullFf;
  const { execFileSync } = await import("child_process");
  /* Liste alignée sur celle du DUPLICATEUR vidéo (processVideos.resolveFfmpeg),
     qui a réglé ce problème depuis longtemps. Manquaient ici :
       · FFMPEG_BIN / FFMPEG_PATH — l'override explicite d'un déploiement ;
       · le binaire que le moteur a DÉJÀ retenu par capacité ;
       · le chemin du profil Nix (nixpacks), seul emplacement sur Railway.
     Sans eux, la recherche pouvait échouer alors qu'un ffmpeg capable était là,
     et la conversion HDR→SDR était silencieusement sautée : vidéo iPhone rendue
     avec les couleurs du fichier brut. */
  let moteur: string | null = null;
  try { moteur = ffmpegBinPath(); } catch { /* aucun binaire résolu */ }
  const candidates = [
    process.env.AI_EDITOR_FFMPEG_FULL,
    process.env.FFMPEG_BIN,
    process.env.FFMPEG_PATH,
    moteur,
    "/tmp/ffmpeg",
    "/usr/bin/ffmpeg",
    "/usr/local/bin/ffmpeg",
    "/nix/var/nix/profiles/default/bin/ffmpeg",
    "ffmpeg",
  ].filter(Boolean).filter((b, i, l) => l.indexOf(b) === i) as string[];
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, ["-hide_banner", "-filters"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] });
      if (/\szscale\s/.test(out)) { console.log(`[ai-editor/render] ffmpeg avec tonemap trouvé : ${bin}`); return (_fullFf = bin); }
    } catch { /* candidat suivant */ }
  }
  console.warn("[ai-editor/render] aucun ffmpeg avec zscale — conversion HDR→SDR impossible, étiquettes préservées à la place");
  return (_fullFf = null);
}

/** Rush HDR → proxy SDR (mis en cache à côté du fichier). Renvoie le chemin à
 *  utiliser : le proxy si la conversion a réussi, l'original sinon. */
/** Prépare le proxy SDR d'un rush HDR — À APPELER À L'UPLOAD (tâche de fond).
 *  Le user attend déjà pendant l'upload : c'est là que la conversion doit avoir
 *  lieu, pas pendant le montage (mesuré : plusieurs minutes d'attente pour
 *  Claude). Au rendu, le proxy est déjà là → coût ZÉRO. Sans danger : si le
 *  fichier n'est pas HDR ou si la conversion échoue, il ne se passe rien. */
export async function prepareSdrProxy(abs: string): Promise<void> {
  try {
    const color = await probeColor(abs);
    if (!color?.isHDR && !(await isOversized(abs))) return;
    const t0 = Date.now();
    const used = await sdrProxy(abs, color);
    if (used !== abs) console.log(`[ai-editor/material] proxy SDR prêt à l'upload en ${((Date.now() - t0) / 1000).toFixed(1)}s : ${path.basename(used)}`);
  } catch (e) {
    console.warn("[ai-editor/material] préparation du proxy SDR échouée (le rendu le refera si besoin) :", (e as Error)?.message);
  }
}

/** Version à ENVOYER À GEMINI. Deux raisons, dont une qui n'est pas la vitesse :
 *
 *  1. TRANSFERT. On expédiait l'original — mesuré : 55 Mo pour une réf iPhone,
 *     et 57 s passées CHEZ GOOGLE (envoi + traitement) alors que le travail
 *     local tenait en 10 s. Un 4K pour une lecture à 2 images/seconde et une
 *     sortie 1080p, c'est du transport pur.
 *  2. FIDÉLITÉ, et c'est le vrai motif. Gemini regardait la réf EN HDR pendant
 *     que le moteur, lui, rend en SDR : il lisait des couleurs que la sortie ne
 *     peut pas reproduire. Le proxy est tonemappé — il voit ce qui SORTIRA.
 *
 *  Le proxy n'existe que si le fichier est HDR ou nettement plus grand que le
 *  canvas (même test que le rendu) : sur un rush déjà léger, aucun coût. Il est
 *  mis en cache à côté du fichier et partagé avec le rendu — pour la matière il
 *  est de toute façon fabriqué à l'upload, donc ici c'est GRATUIT. Tout échec
 *  renvoie l'original : jamais pire qu'avant. */
export async function proxyForViewing(abs: string): Promise<string> {
  try {
    const color = await probeColor(abs);
    if (!color?.isHDR && !(await isOversized(abs))) return abs;
    const used = await sdrProxy(abs, color);
    if (used !== abs) console.log(`[ai-editor/analyze] envoi à Gemini de la version allégée : ${path.basename(used)}`);
    return used;
  } catch { return abs; }
}

/** Version à SERVIR AU NAVIGATEUR (éditeur manuel) : le proxy SDR/allégé s'il a
 *  déjà été fabriqué (à l'upload), sinon l'original. Ne fabrique JAMAIS rien —
 *  une requête de lecture ne doit pas déclencher des minutes de conversion ; un
 *  original HDR se lit moins fidèlement, c'est le repli assumé. */
export async function existingViewingProxy(abs: string): Promise<string> {
  const proxy = abs.replace(/\.[^.]+$/, "") + `.sdr-${PROXY_REV}.mp4`;
  try { const st = await fs.stat(proxy); if (st.size > 1000) return proxy; } catch { /* pas de proxy */ }
  return abs;
}

/** Le rush est-il nettement plus grand que ce qu'on rend ? Une 4K pour une
 *  sortie 1080p, c'est 4× de pixels transportés à CHAQUE rendu, pour rien.
 *  Marge de 20 % : on ne convertit pas un fichier à peine trop grand. */
async function isOversized(abs: string): Promise<boolean> {
  try {
    const { stderr } = await runFFmpeg(ffThreaded(["-hide_banner", "-i", abs]), 20_000, 64_000);
    const line = stderr.split("\n").find((l) => /Stream #.*Video:/.test(l)) ?? "";
    const m = line.match(/,\s*(\d{2,5})x(\d{2,5})/);
    if (!m) return false;
    return Math.min(+m[1], +m[2]) > PROXY_SHORT_EDGE * 1.2;
  } catch { return false; }
}

const _proxyInFlight = new Map<string, Promise<string>>();
async function sdrProxy(abs: string, color: SrcColor | null): Promise<string> {
  // Deux raisons de fabriquer un proxy : HDR (couleurs fausses sinon) ET/OU
  // rush surdimensionné (4K pour une sortie 1080p → rendus 3-4× plus lents).
  if (!color?.isHDR && !(await isOversized(abs))) return abs;
  // Deux rendus lancés en même temps sur le même rush ne doivent pas payer
  // DEUX fois la conversion (plusieurs minutes) : on partage la même promesse.
  const running = _proxyInFlight.get(abs);
  if (running) return running;
  const task = sdrProxyInner(abs, color?.isHDR ? (color.trc || "") : null);
  _proxyInFlight.set(abs, task);
  try { return await task; } finally { _proxyInFlight.delete(abs); }
}
/** `hdrTrc` = courbe du fichier si HDR (choisit la chaîne de conversion), null sinon. */
async function sdrProxyInner(abs: string, hdrTrc: string | null): Promise<string> {
  const isHDR = hdrTrc !== null;
  const proxy = abs.replace(/\.[^.]+$/, "") + `.sdr-${PROXY_REV}.mp4`;
  try { const st = await fs.stat(proxy); if (st.size > 1000) return proxy; } catch { /* à créer */ }
  // HDR → il faut un ffmpeg capable de tonemapper. Simple allègement → celui du
  // moteur suffit (n'importe quel ffmpeg sait réduire une image).
  const bin = isHDR ? await ffmpegWithTonemap() : ffmpegBinPath();
  if (!bin) return abs;
  // Fils : plus généreux que le rendu (c'est un travail unique et bloquant) mais
  // borné, pour ne pas étouffer la duplication vidéo qui tourne en parallèle.
  // Écrit sous un nom TEMPORAIRE puis renommé : un proxy à moitié écrit (ffmpeg
  // tué, redéploiement) ne doit jamais passer pour un proxy valide au prochain appel.
  const tmp = proxy.replace(/\.mp4$/, ".part.mp4");
  const args = ["-y", "-hide_banner", "-loglevel", "error", "-i", abs, "-vf", isHDR ? hdrFiltersFor(hdrTrc!) : DOWNSCALE_FILTER,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p",
    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
    "-c:a", "copy", "-movflags", "+faststart", tmp];
  const t0 = Date.now();
  // Guichet unique : file d'attente + fils bornés + kill garanti à 10 min.
  const ok = await runGatedFfmpeg(bin, args, { timeoutMs: 10 * 60 * 1000, threads: FF_THREADS * 2, maxStderrBytes: 8_000 })
    .then((r) => r.code === 0)
    .catch(() => false);
  if (ok) { try { await fs.rename(tmp, proxy); } catch { /* traité ci-dessous */ } }
  if (!ok || !(await fs.stat(proxy).then((st) => st.size > 1000).catch(() => false))) {
    console.warn("[ai-editor/render] préparation du proxy échouée → rush d'origine conservé");
    await fs.rm(tmp, { force: true }).catch(() => {});
    await fs.rm(proxy, { force: true }).catch(() => {});
    return abs;
  }
  console.log(`[ai-editor/render] proxy ${isHDR ? "SDR (HDR converti)" : "allégé"} créé en ${((Date.now() - t0) / 1000).toFixed(1)}s : ${path.basename(proxy)}`);
  return proxy;
}

/** Options d'encodage qui REPORTENT les étiquettes de couleur de la source. */
function colorTagArgs(c: SrcColor | null): string[] {
  if (!c || !c.isHDR) return [];
  const a: string[] = [];
  if (c.space) a.push("-colorspace", c.space);
  if (c.primaries) a.push("-color_primaries", c.primaries);
  if (c.trc) a.push("-color_trc", c.trc);
  a.push("-color_range", c.range);
  return a;
}

/* ── Probe durée + présence d'audio (ffmpeg -i, lecture stderr) ───────────── */
async function probeAV(p: string): Promise<{ dur: number; hasAudio: boolean }> {
  const { stderr } = await runFFmpeg(ffThreaded(["-hide_banner", "-i", p]), 30_000, 64_000);
  const d = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  const dur = d ? (+d[1]) * 3600 + (+d[2]) * 60 + parseFloat(d[3]) : 0;
  return { dur, hasAudio: /Stream #.*Audio:/.test(stderr) };
}

/** Keyframes d'une variante DÉJÀ rendue (pour get_variant / auto-correction). */
export async function variantKeyframes(userId: string, projectId: string, storedName: string, count = 5): Promise<OutKeyframe[]> {
  const filePath = path.join(projectPaths(userId, projectId).variantsDir, storedName);
  try { await fs.access(filePath); } catch { return []; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_kf_"));
  try {
    const { dur } = await probeAV(filePath);
    return await extractKeyframes(filePath, dur, dir, count);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Keyframes d'un fichier de MATIÈRE (pour get_material : voir un rush précis). */
export async function materialKeyframes(
  userId: string, projectId: string, storedName: string, count = 6,
  /** Bornes de segments (moments/coupes) : on prend le MILIEU de chaque portion,
   *  au lieu d'un intervalle fixe. Un intervalle fixe donnait 5 images sur 29 s —
   *  une toutes les 6 s — impossible de décider d'un montage avec ça. Et les bords
   *  d'un segment sont flous/en mouvement : le milieu est l'état stable. */
  bounds?: number[],
): Promise<OutKeyframe[]> {
  const filePath = materialAbsPath(userId, projectId, storedName);
  try { await fs.access(filePath); } catch { return []; }
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_mkf_"));
  try {
    const { dur } = await probeAV(filePath);
    const marks = [...new Set((bounds ?? []).filter((t) => t > 0.05 && t < dur - 0.05))].sort((a, b) => a - b);
    if (marks.length && dur > 0) {
      const edges = [0, ...marks, dur];
      const mids: number[] = [];
      for (let i = 0; i + 1 < edges.length; i++) {
        const mid = (edges[i] + edges[i + 1]) / 2;
        if (mid > 0.05 && mid < dur - 0.05) mids.push(Math.round(mid * 100) / 100);
      }
      // Segments les plus LONGS d'abord (les plus informatifs), puis remis dans l'ordre.
      const picked = mids
        .map((t, i) => ({ t, len: edges[i + 1] - edges[i] }))
        .sort((a, b) => b.len - a.len).slice(0, count)
        .map((x) => x.t).sort((a, b) => a - b);
      if (picked.length) return await extractKeyframesAt(filePath, picked, dir);
    }
    return await extractKeyframes(filePath, dur, dir, count);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Vignettes à des instants PRÉCIS (et non répartis) — même encodage que
 *  extractKeyframes. Un échec unitaire n'annule pas les autres. */
async function extractKeyframesAt(videoPath: string, times: number[], dir: string): Promise<OutKeyframe[]> {
  const out: OutKeyframe[] = [];
  for (let i = 0; i < times.length; i++) {
    const t = Math.max(0.05, times[i]);
    const p = path.join(dir, `mkf_${i}.jpg`);
    const { code } = await runFFmpeg(ffThreaded(
      ["-hide_banner", "-loglevel", "error", "-ss", t.toFixed(2), "-i", videoPath, "-frames:v", "1", "-vf", "scale=360:-2,format=yuv420p", "-q:v", "6", "-y", p],
    ), 60_000);
    if (code !== 0) continue;
    try {
      const b = await fs.readFile(p);
      await fs.unlink(p).catch(() => {});
      if (b.length > 100 && b[0] === 0xff && b[1] === 0xd8) out.push({ t: Math.round(t * 100) / 100, dataUri: `data:image/jpeg;base64,${b.toString("base64")}` });
    } catch { /* image suivante */ }
  }
  return out;
}
