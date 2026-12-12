// src/lib/uniqueness/engine.ts
//
// Moteur du SCORE D'UNICITÉ (estimation) : à quel point une copie s'écarte de
// son original pour un détecteur de doublons. Lire src/lib/uniqueness/README.md.
//
//   score global = 60 % image + 40 % audio   (image seule si pas de son)
//   image        = 50 % pHash + 50 % CLIP, moyenné sur des captures à 2 /s
//   audio        = empreinte façon Chromaprint (bits « Philips »), taux d'erreur
//   métadonnées  = checklist ✅/❌, NE COMPTE PAS dans le %
//
// 0 % = identique, 100 % = aussi différent que deux vidéos sans rapport.
// Les références « 100 % » (PH_REF, CLIP_REF, AUDIO_REF) viennent de la
// calibration : distance mesurée entre deux vidéos qui n'ont rien à voir.

import { spawn } from "child_process";
import { acquireFfmpegProc } from "@/lib/ffmpeg-gate";
import { deprioritize } from "@/lib/cpu-budget";
import { probeInfo, parseDuration } from "@/lib/ffmpeg-probe";
import { getFFmpegBin } from "@/app/dashboard/videos/processVideos";
import { embedFrames, CLIP_SIDE } from "./clip";

export const FPS = 2;
/** Captures pHash par capture CLIP : le pHash (quasi gratuit) est pris 3× plus
 *  souvent pour retrouver l'instant exact d'une copie rognée/accélérée. */
const DENSE = 3;
/** Fils de décodage ffmpeg (le décodage d'une vidéo 1080p/4K est la part la plus lourde). */
const DECODE_THREADS = Math.max(1, Number(process.env.UNIQ_DECODE_THREADS || 2));
/** Au-delà du 1080p (4K…), le décodage domine (≈ 1 min pour 60 s de 4K HDR
 *  sur 2 fils) → plus de fils pour ces fichiers seulement. Le calcul reste en
 *  priorité basse : une duplication passe toujours devant. */
const DECODE_THREADS_HEAVY = Math.max(1, Number(process.env.UNIQ_DECODE_THREADS_HEAVY || 4));
const HEAVY_PIXELS = 1920 * 1080 * 1.1;
const PH_SIDE = 32;
/** Au-delà, on échantillonne moins souvent (borne le temps de calcul). */
const MAX_FRAMES = Number(process.env.UNIQ_MAX_FRAMES || 120);

// Distances qui valent « 100 % différent » — calibration du 11/12/2026 :
//  • pHash : 0,40–0,44 entre vidéos sans rapport (0,5 en théorie) → 0,42.
//  • CLIP  : 0,60–0,72 entre vidéos sans rapport, mais 0,29–0,35 entre DEUX
//    VIDÉOS DIFFÉRENTES du même créateur dans le même décor. Une autre vidéo
//    du créateur est un contenu unique → c'est elle qui vaut 100 % : 0,35.
//  • audio : 0,48–0,50 entre sons sans rapport (après recherche du meilleur
//    alignement, qui fait baisser le hasard d'environ 0,01) → 0,45.
export const PH_REF = Number(process.env.UNIQ_PH_REF || 0.42);
export const CLIP_REF = Number(process.env.UNIQ_CLIP_REF || 0.35);
export const AUDIO_REF = Number(process.env.UNIQ_AUDIO_REF || 0.45);
export const W_IMAGE = 0.6;
export const W_PHASH = 0.5;

export type MetaInfo = {
  device: string | null;
  date: string | null;
  gps: string | null;
  encoding: string | null;
};

/** prints[k] = empreinte (32 bits par trame) analysée avec les bandes décalées
 *  de PITCH_STEPS[k] demi-tons ; prints[PITCH_CENTER] = sans décalage. */
export type AudioPrint = { prints: Uint32Array[]; silent: boolean; hopSec: number };

export type Signature = {
  durationSec: number;
  /** pHash, captures DENSES (DENSE × sampleFps) : sert à caler les instants. */
  ph: Uint8Array[];
  /** pHash de la capture retournée horizontalement (un détecteur sait voir un miroir). */
  phFlip: Uint8Array[];
  /** CLIP, une capture sur DENSE (sampleFps, 2 /s) : emb[i] ↔ ph[i × DENSE]. */
  emb: Float32Array[];
  audio: AudioPrint | null;
  meta: MetaInfo;
  sampleFps: number;
};

export type CompareResult = {
  image: number;        // 0–100
  audio: number | null; // null = pas de son
  global: number;       // 0–100
  raw: { phDist: number; clipDist: number; ber: number | null; frames: number; offsetFrames: number };
};

// ── ffmpeg → stdout brut ────────────────────────────────────────────────────
async function ffmpegStdout(args: string[], signal?: AbortSignal, threads = DECODE_THREADS): Promise<Buffer> {
  const bin = await getFFmpegBin();
  const release = await acquireFfmpegProc(signal);
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const p = spawn(bin, ["-nostdin", "-threads", String(threads), ...args], { stdio: ["ignore", "pipe", "pipe"] });
      deprioritize(p);
      const chunks: Buffer[] = [];
      let err = "";
      const onAbort = () => p.kill("SIGKILL");
      signal?.addEventListener("abort", onAbort, { once: true });
      p.stdout.on("data", (c: Buffer) => chunks.push(c));
      p.stderr.on("data", (c: Buffer) => { if (err.length < 4000) err += c; });
      p.on("error", reject);
      p.on("close", (code) => {
        signal?.removeEventListener("abort", onAbort);
        if (code === 0) resolve(Buffer.concat(chunks));
        else reject(new Error(`ffmpeg ${code}: ${err.slice(-400)}`));
      });
    });
  } finally {
    release();
  }
}

// ── Métadonnées (lues dans la sortie de `ffmpeg -i`) ─────────────────────────
function tag(stderr: string, keys: string[]): string | null {
  for (const k of keys) {
    const m = stderr.match(new RegExp(`^\\s*${k.replace(/\./g, "\\.")}\\s*:\\s*(.+)$`, "mi"));
    if (m) return m[1].trim();
  }
  return null;
}
export function parseMeta(stderr: string): MetaInfo {
  const model = tag(stderr, ["com.apple.quicktime.model", "model", "com.android.model"]);
  const make = tag(stderr, ["com.apple.quicktime.make", "make", "com.android.manufacturer"]);
  const date = tag(stderr, ["com.apple.quicktime.creationdate", "creation_time", "date"]);
  const gps = tag(stderr, ["com.apple.quicktime.location.ISO6709", "location", "com.android.capture.location"]);
  const vline = stderr.match(/Stream #\d+:\d+.*?: Video: ([^\n]+)/)?.[1] ?? "";
  const vcodec = vline.split(",")[0]?.trim() ?? "";
  const vbr = vline.match(/(\d+) kb\/s/)?.[1] ?? "";
  const encoder = tag(stderr, ["encoder", "com.apple.quicktime.software", "software"]) ?? "";
  const encoding = [vcodec, vbr && `${vbr} kb/s`, encoder].filter(Boolean).join(" · ") || null;
  return { device: [make, model].filter(Boolean).join(" ") || null, date, gps, encoding };
}

export type MetaCheck = { device: boolean; date: boolean; gps: boolean | null; encoding: boolean };
/** ✅ = la valeur de la copie diffère de l'original. gps null = absent des deux (rien à changer). */
export function metaChecklist(orig: MetaInfo, copy: MetaInfo): MetaCheck {
  const changed = (a: string | null, b: string | null) => !!b && a !== b;
  return {
    device: changed(orig.device, copy.device),
    date: changed(orig.date, copy.date),
    gps: !orig.gps && !copy.gps ? null : orig.gps !== copy.gps,
    encoding: changed(orig.encoding, copy.encoding),
  };
}

// ── pHash ────────────────────────────────────────────────────────────────────
const COS = (() => {
  const c = new Float64Array(PH_SIDE * PH_SIDE);
  for (let u = 0; u < PH_SIDE; u++) for (let x = 0; x < PH_SIDE; x++) c[u * PH_SIDE + x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * PH_SIDE));
  return c;
})();
function phash(gray: Uint8Array, flip = false): Uint8Array {
  const N = PH_SIDE, K = 8;
  const px = (x: number, y: number) => gray[y * N + (flip ? N - 1 - x : x)];
  const coef: number[] = [];
  for (let u = 0; u < K; u++) for (let v = 0; v < K; v++) {
    if (u === 0 && v === 0) continue;
    let s = 0;
    for (let x = 0; x < N; x++) { const cu = COS[u * N + x]; for (let y = 0; y < N; y++) s += px(x, y) * cu * COS[v * N + y]; }
    coef.push(s);
  }
  const med = [...coef].sort((a, b) => a - b)[coef.length >> 1];
  return Uint8Array.from(coef, (c) => (c > med ? 1 : 0));
}
/** 224×224 RGB → 32×32 luminance (moyenne de blocs 7×7). */
function toGray32(rgb: Uint8Array): Uint8Array {
  const B = CLIP_SIDE / PH_SIDE;
  const out = new Uint8Array(PH_SIDE * PH_SIDE);
  for (let by = 0; by < PH_SIDE; by++) for (let bx = 0; bx < PH_SIDE; bx++) {
    let s = 0;
    for (let y = by * B; y < (by + 1) * B; y++) for (let x = bx * B; x < (bx + 1) * B; x++) {
      const o = (y * CLIP_SIDE + x) * 3;
      s += 0.299 * rgb[o] + 0.587 * rgb[o + 1] + 0.114 * rgb[o + 2];
    }
    out[by * PH_SIDE + bx] = Math.round(s / (B * B));
  }
  return out;
}
function hamming(a: Uint8Array, b: Uint8Array): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] !== b[i] ? 1 : 0;
  return d / a.length;
}
function cosDist(a: Float32Array, b: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return 1 - s;
}

// ── Audio : empreinte « Philips » (base de Chromaprint) ──────────────────────
// 11 025 Hz mono, fenêtres 2048 / pas 512, 33 bandes log 300–3000 Hz.
// Un bit = le sens de la variation d'énergie entre bandes voisines d'une trame
// à l'autre → insensible au volume, sensible à la tonalité/au tempo/au mixage.
const SR = 11025, W = 2048, HOP = 512, NB = 33;
const WIN = Float64Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (W - 1)));
// Tolérance au changement de tonalité (pitch) : un vrai détecteur audio
// reconnaît encore un morceau monté/descendu d'un demi-ton. On analyse donc
// aussi l'original avec des bandes décalées de −2 à +2 demi-tons.
const PITCH_STEPS = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2];
const PITCH_CENTER = PITCH_STEPS.indexOf(0);
const BINS_BY_PITCH = PITCH_STEPS.map((st) => {
  const f = Math.pow(2, st / 12);
  return Array.from({ length: NB + 1 }, (_, i) => Math.round((300 * f * Math.pow(10, i / NB) * W) / SR));
});
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
async function audioPrint(file: string, hasAudio: boolean, signal?: AbortSignal): Promise<AudioPrint | null> {
  if (!hasAudio) return null;
  let pcm: Buffer;
  try {
    pcm = await ffmpegStdout(["-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(SR), "-f", "s16le", "-"], signal);
  } catch {
    return null;
  }
  if (pcm.length < SR * 2) return null;
  const x = new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1);
  const nFrames = Math.floor((x.length - W) / HOP) + 1;
  const P = PITCH_STEPS.length;
  // energies[p][n*NB + b]
  const energies = PITCH_STEPS.map(() => new Float64Array(nFrames * NB));
  const re = new Float64Array(W), im = new Float64Array(W), pow = new Float64Array(W / 2);
  for (let n = 0; n < nFrames; n++) {
    const s = n * HOP;
    for (let i = 0; i < W; i++) { re[i] = x[s + i] * WIN[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k < W / 2; k++) pow[k] = re[k] * re[k] + im[k] * im[k];
    for (let p = 0; p < P; p++) {
      const bins = BINS_BY_PITCH[p], e = energies[p];
      for (let b = 0; b < NB; b++) {
        let acc = 0;
        for (let k = bins[b]; k < Math.max(bins[b + 1], bins[b] + 1); k++) acc += pow[k];
        e[n * NB + b] = acc;
      }
    }
  }
  // 32 bits par trame (NB − 1 = 32) rangés dans un entier → comparaison par popcount.
  const prints = energies.map((e) => {
    const out = new Uint32Array(Math.max(0, nFrames - 1));
    for (let n = 1; n < nFrames; n++) {
      let w = 0;
      for (let m = 0; m < NB - 1; m++) {
        const cur = e[n * NB + m] - e[n * NB + m + 1], prev = e[(n - 1) * NB + m] - e[(n - 1) * NB + m + 1];
        if (cur - prev > 0) w |= 1 << m;
      }
      out[n - 1] = w >>> 0;
    }
    return out;
  });
  let level = 0;
  for (let i = 0; i < x.length; i += 7) level += Math.abs(x[i]);
  return { prints, silent: level / (x.length / 7) < 30, hopSec: HOP / SR };
}
function popcount(v: number): number {
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}
/** Taux de bits différents entre `a` (décalage de tonalité p) et `b` (sans décalage), à ratio/offset donnés. */
function berAt(a: Uint32Array, b: Uint32Array, ratio: number, off: number, stride: number): number {
  let diff = 0, tot = 0;
  for (let i = 0; i < a.length; i += stride) {
    const j = Math.round(i * ratio) + off;
    if (j < 0 || j >= b.length) continue;
    diff += popcount((a[i] ^ b[j]) >>> 0);
    tot += 32;
  }
  return tot > (a.length / stride) * 8 ? diff / tot : 1;
}
/**
 * Taux de bits différents à la MEILLEURE superposition : on cherche la vitesse
 * (même vitesse, ratio des durées, ou ±10 % par pas de 1 %), la coupe au début
 * (±1,5 s) et la tonalité (±2 demi-tons) — comme le ferait un détecteur. Recherche
 * sur 1 trame sur 4, puis mesure exacte sur toutes les trames au meilleur réglage.
 */
function audioBer(a: AudioPrint, b: AudioPrint, durRatio: number): number | null {
  const B = b.prints[PITCH_CENTER];
  if (!a.prints[PITCH_CENTER].length || !B.length) return null;
  const ratios = new Set<number>([1, Math.round(durRatio * 1000) / 1000]);
  for (let r = 0.9; r <= 1.1001; r += 0.01) ratios.add(Math.round(r * 100) / 100);
  const maxOff = Math.round(1.5 / a.hopSec);
  let best = { ber: 1, p: PITCH_CENTER, r: 1, off: 0 };
  for (let p = 0; p < a.prints.length; p++) {
    const A = a.prints[p];
    for (const r of ratios) {
      // Pas de 1 trame : l'empreinte ne colle qu'à la trame près (46 ms).
      for (let off = -maxOff; off <= maxOff; off++) {
        const e = berAt(A, B, r, off, 4);
        if (e < best.ber) best = { ber: e, p, r, off };
      }
    }
  }
  // Affinage : tous les décalages voisins, toutes les trames.
  let fine = 1;
  for (let off = best.off - 3; off <= best.off + 3; off++) fine = Math.min(fine, berAt(a.prints[best.p], B, best.r, off, 1));
  return fine;
}

// ── Signature d'une vidéo (calculée UNE fois par fichier) ────────────────────
export async function signature(file: string, signal?: AbortSignal): Promise<Signature> {
  const probe = await probeInfo(file, await getFFmpegBin(), "uniqueness");
  const durationSec = parseDuration(probe.stderr) ?? 0;
  const hasAudio = /Stream #\d+:\d+.*?: Audio:/.test(probe.stderr);
  const dim = probe.stderr.match(/Stream #\d+:\d+.*?: Video:.*?\b(\d{3,5})x(\d{3,5})\b/);
  const decodeThreads = dim && Number(dim[1]) * Number(dim[2]) > HEAVY_PIXELS ? DECODE_THREADS_HEAVY : DECODE_THREADS;
  // Plafond de captures : 2 /s jusqu'à 60 s, moins souvent au-delà.
  const sampleFps = durationSec > 0 ? Math.min(FPS, MAX_FRAMES / durationSec) : FPS;
  // UN SEUL décodage : captures 224×224 RGB (pour CLIP) ; la version 32×32 en
  // gris du pHash en est tirée par moyenne de blocs 7×7 (224 = 32 × 7).
  const [rgb, audio] = await Promise.all([
    ffmpegStdout(["-v", "error", "-i", file, "-an", "-vf", `fps=${(sampleFps * DENSE).toFixed(4)},scale=${CLIP_SIDE}:${CLIP_SIDE}:flags=area`, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], signal, decodeThreads),
    audioPrint(file, hasAudio, signal),
  ]);
  const rgbSize = CLIP_SIDE * CLIP_SIDE * 3;
  const n = Math.floor(rgb.length / rgbSize);
  const ph: Uint8Array[] = [], phFlip: Uint8Array[] = [], rgbFrames: Uint8Array[] = [];
  for (let i = 0; i < n; i++) {
    const f = rgb.subarray(i * rgbSize, (i + 1) * rgbSize);
    const g = toGray32(f);
    ph.push(phash(g));
    phFlip.push(phash(g, true));
    if (i % DENSE === 0) rgbFrames.push(f);
  }
  const emb = await embedFrames(rgbFrames);
  return { durationSec, ph, phFlip, emb, audio, meta: parseMeta(probe.stderr), sampleFps };
}

const pct = (d: number, ref: number) => Math.max(0, Math.min(100, Math.round((d / ref) * 100)));

/**
 * Compare deux signatures. `a` = référence (l'original), `b` = la copie.
 * Réaligne les instants : la copie peut être accélérée/ralentie (ratio des
 * durées) et rognée au début (décalage cherché sur ±2 captures). Pour chaque
 * capture de l'original, on garde la capture de la copie LA PLUS PROCHE autour
 * du même instant — c'est ce que ferait un détecteur.
 */
export function compareSignatures(a: Signature, b: Signature): CompareResult {
  const ratio = a.durationSec > 0 && b.durationSec > 0 ? b.durationSec / a.durationSec : 1;
  const nb = b.ph.length;
  const phAt = (i: number, j: number) => Math.min(hamming(a.ph[i], b.ph[j]), hamming(a.phFlip[i], b.ph[j]));
  // 1) Vitesse et coupe au début, sur les captures denses : une durée différente
  //    peut venir d'une vitesse changée (→ ratio des durées) OU d'une simple
  //    coupe (→ même vitesse). On garde l'alignement le plus proche (±1,5 s).
  const base = b.sampleFps / a.sampleFps;
  const maxOff = Math.round(1.5 * a.sampleFps * DENSE);
  let step = base, bestOff = 0, bestMean = Infinity;
  for (const r of new Set([1, ratio])) {
    const st = base * r;
    for (let off = -maxOff; off <= maxOff; off++) {
      let sum = 0, k = 0;
      for (let i = 0; i < a.ph.length; i += DENSE) {
        const j = Math.round(i * st) + off;
        if (j < 0 || j >= nb) continue;
        sum += phAt(i, j); k++;
      }
      if (k > a.emb.length / 3 && sum / k < bestMean) { bestMean = sum / k; bestOff = off; step = st; }
    }
  }
  // 2) Pour chaque capture CLIP de l'original : la capture dense de la copie la
  //    plus proche (±1 capture dense) pour le pHash ; pour CLIP, la capture de
  //    la copie la plus proche de cet instant (et ses voisines).
  let sumPh = 0, sumClip = 0, k = 0;
  for (let e = 0; e < a.emb.length; e++) {
    const i = e * DENSE;
    if (i >= a.ph.length) break;
    const c = Math.round(i * step) + bestOff;
    let dPh = 1, jBest = -1;
    for (let j = c - 1; j <= c + 1; j++) {
      if (j < 0 || j >= nb) continue;
      const d = phAt(i, j);
      if (d < dPh) { dPh = d; jBest = j; }
    }
    if (jBest < 0) continue;
    const ce = Math.round(jBest / DENSE);
    let dClip = 2;
    for (let f = ce - 1; f <= ce + 1; f++) {
      if (f < 0 || f >= b.emb.length) continue;
      dClip = Math.min(dClip, cosDist(a.emb[e], b.emb[f]));
    }
    if (dClip === 2) continue;
    sumPh += dPh; sumClip += dClip; k++;
  }
  const phDist = k ? sumPh / k : 0.5;
  const clipDist = k ? sumClip / k : 0.5;
  const image = Math.round(W_PHASH * pct(phDist, PH_REF) + (1 - W_PHASH) * pct(clipDist, CLIP_REF));
  const ber = a.audio && b.audio && !a.audio.silent ? audioBer(a.audio, b.audio, ratio) : null;
  const audio = ber === null ? null : pct(ber, AUDIO_REF);
  const global = audio === null ? image : Math.round(W_IMAGE * image + (1 - W_IMAGE) * audio);
  return { image, audio, global, raw: { phDist, clipDist, ber, frames: k, offsetFrames: bestOff } };
}

export { THRESHOLDS } from "./thresholds";
/** Deux copies d'un même lot plus proches que ça entre elles → alerte. */
export const PAIR_MIN = Number(process.env.UNIQ_PAIR_MIN || 30);
