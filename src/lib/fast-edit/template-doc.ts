// src/lib/fast-edit/template-doc.ts
//
// ── TEMPLATE FAST EDIT (format v2) ───────────────────────────────────────────
// Un template = des éléments posés PAR-DESSUS une vidéo, jamais une
// modification du rush. Il est stocké en JSON (table fast_edit_templates,
// colonne `overlay`) et appliqué tel quel à chaque vidéo du montage en série.
//
//   · textes        → EditCaption du moteur (mêmes réglages que l'éditeur
//                     manuel) ; un texte peut être VARIABLE (rempli à la
//                     génération, nommé : « Caption », « CTA »…) ;
//   · sous-titres   → générés depuis la voix de chaque rush (mots horodatés) ;
//   · images        → logo / sticker (data URI), incrustés via SegOverlay ;
//   · hook          → effet d'ouverture, traduit en primitives du moteur.
//
// TIMING ADAPTATIF : chaque élément a un ANCRAGE — « depuis le début »
// (offset, durée), « jusqu'à la fin » (les N dernières secondes) ou « toute la
// vidéo ». buildPlan() résout ces ancrages sur la durée réelle de chaque rush.
//
// Aucune dépendance serveur : importable côté client (éditeur, aperçu) comme
// côté serveur (rendu).

import type { EditCaption, EditPlan, EditSegment, SegOverlay, OverlayAnim } from "@/lib/ai-editor/plan-types";
import { resolveFontKey } from "@/lib/ai-editor/font-catalog";

export const HOOKS = ["curtain", "shutter", "wipe", "flash", "fade", "shake"] as const;
export type Hook = (typeof HOOKS)[number];
export const HOOK_SECONDS: Record<Hook, number> = { curtain: 0.8, shutter: 0.8, wipe: 0.6, flash: 0.5, fade: 0.7, shake: 0.6 };

export type AnchorMode = "start" | "end" | "full";
/** start : [offset, offset+duration] · end : [D−offset−duration, D−offset] · full : [0, D] */
export type Anchor = { mode: AnchorMode; offset: number; duration: number };

/** Réglages d'un texte (EditCaption sans son timing, recalculé au rendu). */
export type TextStyle = Omit<EditCaption, "startSec" | "endSec" | "words" | "counter" | "spans" | "lane">;

export type TplText = { id: string; kind: "text"; anchor: Anchor; style: TextStyle; variable?: { name: string } };
export type SubMode = "karaoke" | "wordByWord" | "phrase";
export type TplSubs = { id: string; kind: "subtitles"; anchor: Anchor; style: TextStyle; mode: SubMode; maxWords: number };
export type TplImage = {
  id: string; kind: "image"; anchor: Anchor;
  src: string;            // data:image/… (logo, sticker) — stocké avec le template
  x: number; y: number;   // coin haut-gauche, % du cadre
  width: number;          // % de la largeur du cadre
  aspect: number;         // largeur/hauteur de l'image (garde ses proportions)
  opacity?: number; borderRadius?: number; shape?: "rect" | "circle";
  enter?: OverlayAnim; exit?: OverlayAnim;
};
export type TplElement = TplText | TplSubs | TplImage;

export type TemplateDoc = {
  v: 2;
  hook: Hook | null;
  elements: TplElement[];
  /** Vignette JPEG (data URI) générée depuis l'aperçu à l'enregistrement. */
  thumb?: string;
  /** Durée (s) de la timeline sur laquelle le template a été monté. Absente sur
   *  les anciens templates → DEMO_DURATION (la timeline d'exemple fait 10 s). */
  base?: number;
};

/** Limites d'un template : 20 textes (textes + sous-titres) et 4 images max. */
export const TPL_LIMITS = { texts: 20, elements: 24, images: 4, imageBytes: 400_000, thumbBytes: 200_000, textChars: 200, varName: 24 };
/** Durée de la vidéo d'exemple quand aucune n'est chargée (démo). */
export const DEMO_DURATION = 10;

/* ── Ancrages ────────────────────────────────────────────────────────────── */

/** Durée mini d'un élément = UNE image à 30 i/s (comme CapCut). */
export const MIN_ELEMENT_SEC = 1 / 30;

/** Style par DÉFAUT d'un nouveau texte (éditeur de template + éditeur manuel) :
 *  le texte natif Instagram / TikTok — blanc, contour noir fin, Montserrat
 *  semi-gras (la plus proche de leur police « Classique »), interligne serré. */
export const INSTA_TEXT_STYLE = {
  font: "grotesk", fontWeight: 600, fontSize: 62, color: "#ffffff",
  strokeColor: "#000000", strokeWidth: 8, lineHeight: 1.12,
  wrapWidth: 860, // ≈ 80 % du cadre : passe à la ligne comme Instagram (réglable aux poignées latérales)
} as const;
const toFrame = (v: number) => Math.round(Math.round(v * 30) / 30 * 1000) / 1000;

/** Seuil « petit texte de fin » : un texte qui touche la fin de la timeline et
 *  dure au plus ça (ex. « Abonne-toi » sur les 2 dernières secondes) reste COLLÉ
 *  à la fin de chaque vidéo ; plus long, il démarre à son heure et va jusqu'au bout. */
export const END_STICKY_SEC = 3;

/** Fenêtre d'affichage d'un élément sur une vidéo de durée D.
 *  `base` = durée de la timeline où le template a été monté (rendu : doc.base,
 *  10 s par défaut). Sans `base` : la vidéo EST la timeline (studio) → la
 *  fenêtre est exactement celle posée sur la timeline.
 *
 *  RÈGLE « ce que tu poses = ce que tu obtiens » (les durées des rushes ne sont
 *  presque jamais celles du montage) :
 *   1. un texte apparaît à l'HEURE où il est posé sur la timeline ;
 *   2. un texte qui touche la fin de la timeline reste jusqu'à la fin de la vidéo ;
 *   3. un PETIT texte de fin (≤ END_STICKY_SEC) reste collé à la fin ;
 *   4. rush plus court : les textes posés tout en fin de montage sont resserrés
 *      dans la dernière seconde utile (visibles, ordre d'apparition gardé).
 *  Le mode (Début / Fin / Toute la vidéo) sert à poser le texte sur la timeline
 *  de montage ; « Toute la vidéo » couvre toujours toute la vidéo.
 *  Avant (cas réel, déc. 2026) : « les 7,4 dernières secondes » démarrait à 0 sur
 *  un rush de 6,6 s (révélation visible d'entrée) et un texte posé jusqu'au bout
 *  disparaissait à 10 s sur un rush plus long. */
/** Rush plus court que le montage : jusqu'à K, l'heure du montage est gardée
 *  telle quelle ; au-delà, resserrée jusqu'à T (départ visible ≥ 0,5 s). */
export function squeezeKnee(dur: number): { K: number; T: number } {
  const T = dur - Math.min(0.5, dur / 2);
  return { K: Math.max(0, T - 1), T };
}

export function resolveWindow(a: Anchor, D: number, base?: number): [number, number] {
  const dur = Math.max(0.1, D);
  if (a.mode === "full") return [0, dur];
  const B = base && base > 0.1 ? base : dur;
  const len = Math.max(MIN_ELEMENT_SEC, a.duration);
  const off = Math.max(0, a.offset);
  // Fenêtre posée sur la timeline de montage.
  let s0 = a.mode === "start" ? off : B - off - len;
  let e0 = s0 + len;
  s0 = Math.max(0, Math.min(s0, B - MIN_ELEMENT_SEC));
  e0 = Math.max(s0 + MIN_ELEMENT_SEC, Math.min(e0, B));
  const L = e0 - s0;
  const toEnd = B - e0 <= 0.1; // touche la fin de la timeline
  let s = s0, e = toEnd ? dur : e0;                                                // règles 1-2
  if (toEnd && L <= Math.min(END_STICKY_SEC, B / 2)) { s = dur - L; e = dur; }   // règle 3
  else if (B > dur) {
    // Règle 4 : heures du montage gardées jusqu'à K, puis la fin du montage
    // [K, B] est resserrée dans [K, T] (T = dernier départ encore visible).
    // Fonction CROISSANTE : l'ordre d'apparition ne peut jamais s'inverser.
    const { K, T } = squeezeKnee(dur);
    if (s0 > K) { s = K + ((s0 - K) * (T - K)) / (B - K); e = toEnd ? dur : s + L; }
  }
  s = Math.max(0, Math.min(s, dur - MIN_ELEMENT_SEC));
  e = Math.max(s + MIN_ELEMENT_SEC, Math.min(e, dur));
  // Arrondi à la frame SANS dépasser la fin de la vidéo (10,02 s → 10,000, pas 10,033).
  const lastFrame = Math.floor(dur * 30 + 1e-6) / 30;
  return [Math.min(toFrame(s), Math.max(0, lastFrame - MIN_ELEMENT_SEC)), Math.min(toFrame(e), Math.max(lastFrame, MIN_ELEMENT_SEC))];
}

/** Inverse : à partir d'une fenêtre posée sur la timeline d'exemple, recalcule
 *  l'ancrage dans le MÊME mode (le mode est un choix du user, pas déduit). */
export function anchorFromWindow(mode: AnchorMode, s: number, e: number, D: number): Anchor {
  const r = toFrame; // précision à l'image (avant : 0,05 s, et 0,2 s minimum)
  if (mode === "full") return { mode, offset: 0, duration: r(D) };
  if (mode === "start") return { mode, offset: r(Math.max(0, s)), duration: r(Math.max(MIN_ELEMENT_SEC, e - s)) };
  return { mode, offset: r(Math.max(0, D - e)), duration: r(Math.max(MIN_ELEMENT_SEC, e - s)) };
}

/* ── Variables (textes remplis à la génération) ──────────────────────────── */

export function variableSlots(doc: TemplateDoc): { id: string; name: string; sample: string }[] {
  return doc.elements.flatMap((e) => (e.kind === "text" && e.variable ? [{ id: e.id, name: e.variable.name, sample: e.style.text }] : []));
}

/* ── Validation / nettoyage (tout ce qui vient du client) ────────────────── */

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const ANIMS: readonly string[] = ["none", "slideLeft", "slideRight", "slideUp", "slideDown", "fade", "pop"];
const idOk = (v: unknown) => (typeof v === "string" && /^[a-z0-9_-]{1,40}$/i.test(v) ? v : Math.random().toString(36).slice(2, 10));

function cleanAnchor(a: unknown): Anchor {
  const o = (a ?? {}) as Partial<Anchor>;
  const mode: AnchorMode = o.mode === "end" || o.mode === "full" ? o.mode : "start";
  return { mode, offset: clamp(num(o.offset, 0), 0, 600), duration: clamp(num(o.duration, 3), MIN_ELEMENT_SEC, 600) };
}
function cleanStyle(s: unknown): TextStyle {
  const o = { ...((s ?? {}) as Record<string, unknown>) };
  for (const k of ["startSec", "endSec", "words", "counter", "spans", "lane"]) delete o[k];
  const st = o as TextStyle;
  st.text = String(st.text ?? "").slice(0, TPL_LIMITS.textChars);
  if (st.font != null && !resolveFontKey(st.font)) st.font = undefined;
  return st;
}

export function normalizeDoc(raw: unknown): TemplateDoc | null {
  const d = raw as Partial<TemplateDoc> | null;
  if (!d || d.v !== 2 || !Array.isArray(d.elements)) return null;
  const hook = HOOKS.includes(d.hook as Hook) ? (d.hook as Hook) : null;
  const elements: TplElement[] = [];
  let images = 0;
  let texts = 0;
  for (const e of d.elements.slice(0, TPL_LIMITS.elements)) {
    if (!e || typeof e !== "object") continue;
    const id = idOk((e as TplElement).id);
    const anchor = cleanAnchor((e as TplElement).anchor);
    if ((e.kind === "text" || e.kind === "subtitles") && texts >= TPL_LIMITS.texts) continue;
    if (e.kind === "text") {
      const style = cleanStyle(e.style);
      const name = e.variable ? String(e.variable.name ?? "").trim().slice(0, TPL_LIMITS.varName) : "";
      if (!style.text.trim() && !name) continue;
      elements.push({ id, kind: "text", anchor, style, ...(e.variable ? { variable: { name: name || "Caption" } } : {}) });
      texts++;
    } else if (e.kind === "subtitles") {
      const mode: SubMode = e.mode === "wordByWord" || e.mode === "phrase" ? e.mode : "karaoke";
      elements.push({ id, kind: "subtitles", anchor, style: cleanStyle(e.style), mode, maxWords: Math.round(clamp(num(e.maxWords, 3), 1, 8)) });
      texts++;
    } else if (e.kind === "image") {
      if (images >= TPL_LIMITS.images) continue;
      if (typeof e.src !== "string" || !/^data:image\/(png|jpeg|webp|gif);base64,/.test(e.src) || e.src.length > TPL_LIMITS.imageBytes * 1.37) continue;
      images++;
      elements.push({
        id, kind: "image", anchor, src: e.src,
        x: clamp(num(e.x, 10), -50, 100), y: clamp(num(e.y, 10), -50, 100),
        width: clamp(num(e.width, 30), 3, 100), aspect: clamp(num(e.aspect, 1), 0.1, 10),
        opacity: e.opacity != null ? clamp(num(e.opacity, 1), 0.05, 1) : undefined,
        borderRadius: e.borderRadius != null ? clamp(num(e.borderRadius, 0), 0, 400) : undefined,
        shape: e.shape === "circle" ? "circle" : undefined,
        enter: ANIMS.includes(String(e.enter)) ? e.enter : undefined,
        exit: ANIMS.includes(String(e.exit)) ? e.exit : undefined,
      });
    }
  }
  if (!hook && !elements.length) return null;
  const thumb = typeof d.thumb === "string" && d.thumb.startsWith("data:image/jpeg;base64,") && d.thumb.length < TPL_LIMITS.thumbBytes * 1.37 ? d.thumb : undefined;
  const base = typeof d.base === "number" && Number.isFinite(d.base) ? clamp(Math.round(d.base * 100) / 100, 0.5, 600) : undefined;
  return { v: 2, hook, elements, ...(thumb ? { thumb } : {}), ...(base ? { base } : {}) };
}

export const docHas = (doc: TemplateDoc, what: "hook" | "caption" | "subtitles" | "image"): boolean =>
  what === "hook" ? !!doc.hook
    : what === "caption" ? doc.elements.some((e) => e.kind === "text")
      : doc.elements.some((e) => e.kind === (what === "subtitles" ? "subtitles" : "image"));

/* ── Sous-titres : mots horodatés → blocs de N mots (coupés aux pauses) ── */

export type Word = { text: string; startSec: number; endSec: number };
export function subtitleCaptions(el: TplSubs, words: Word[], win: [number, number]): EditCaption[] {
  const ws = words.filter((w) => w.startSec >= win[0] - 0.01 && w.endSec <= win[1] + 0.05 && w.text.trim());
  const out: EditCaption[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (!cur.length) return;
    const start = cur[0].startSec, end = Math.max(cur[cur.length - 1].endSec, start + 0.25);
    const c: EditCaption = { ...el.style, text: cur.map((w) => w.text).join(" "), startSec: start, endSec: end };
    if (el.mode !== "phrase") {
      c.animation = el.mode;
      c.words = cur.map((w) => ({ text: w.text, start: w.startSec, end: w.endSec }));
    }
    out.push(c);
    cur = [];
  };
  for (const w of ws) {
    const prev = cur[cur.length - 1];
    if (prev && (w.startSec - prev.endSec > 0.6 || /[.!?…]$/.test(prev.text) || cur.length >= el.maxWords)) flush();
    cur.push(w);
  }
  flush();
  // Pas de chevauchement : un bloc s'arrête quand le suivant commence.
  for (let i = 0; i + 1 < out.length; i++) out[i].endSec = Math.min(out[i].endSec, out[i + 1].startSec);
  return out;
}

/* ── Hook → primitives du moteur ─────────────────────────────────────────── */

function hookPrimitives(h: Hook): { seg: Partial<EditSegment>; overlays: SegOverlay[] } {
  const d = HOOK_SECONDS[h];
  const panel = (o: Partial<SegOverlay>): SegOverlay => ({ color: "#000000", startSec: 0, endSec: d, exitDuration: d, easing: "easeOut", zIndex: 50, ...o });
  switch (h) {
    case "curtain": return { seg: {}, overlays: [panel({ x: 0, y: 0, width: 51, height: 100, exit: "slideLeft" }), panel({ x: 49, y: 0, width: 51, height: 100, exit: "slideRight" })] };
    case "shutter": return { seg: {}, overlays: [panel({ x: 0, y: 0, width: 100, height: 51, exit: "slideUp" }), panel({ x: 0, y: 49, width: 100, height: 51, exit: "slideDown" })] };
    case "wipe": return { seg: {}, overlays: [panel({ x: 0, y: 0, width: 100, height: 100, exit: "slideLeft" })] };
    case "flash": return { seg: { fadeIn: d, fadeColor: "white", fadeEasing: "linear" }, overlays: [] };
    case "fade": return { seg: { fadeIn: d, fadeColor: "black" }, overlays: [] };
    case "shake": return { seg: { shakeAt: [{ t: 0.05, intensity: 0.9, duration: d }] }, overlays: [] };
  }
}

/* ── Le cœur : template + un rush → EditPlan du moteur ───────────────────── */

export type BuildInput = {
  materialId: string;
  durationSec: number;
  portrait: boolean;
  words?: Word[] | null;
  /** id d'élément image → id de matière (image déjà déposée dans le projet). */
  imageMaterials: Record<string, string>;
  /** id de texte variable → texte saisi (ou varié). */
  values: Record<string, string>;
  label?: string;
  /** « Varier aussi la vidéo » : retouche du rush AVANT le template (rush.ts). */
  rush?: import("./rush").RushTweak;
};

export function buildPlan(doc: TemplateDoc, inp: BuildInput): EditPlan {
  const full = Math.max(0.5, inp.durationSec);
  const rush = inp.rush;
  const t0 = rush ? Math.max(0, rush.trimStart) : 0;
  const t1 = rush ? Math.max(0, rush.trimEnd) : 0;
  // Durée UTILE (après coupe) : tout le template se cale dessus.
  const D = t0 + t1 < full - 0.5 ? full - t0 - t1 : full;
  const cut = D !== full;
  const seg: EditSegment = {
    materialId: inp.materialId,
    startSec: cut ? Math.round(t0 * 100) / 100 : 0,
    endSec: Math.round((cut ? full - t1 : full) * 100) / 100,
    fit: inp.portrait ? "cover" : "blurFill",
  };
  if (rush) {
    if (rush.scale > 1.001) Object.assign(seg, { scale: rush.scale, offsetX: rush.offsetX, offsetY: rush.offsetY });
    if (Math.abs(rush.volume - 1) > 0.001) seg.volume = rush.volume;
    if (Math.abs(rush.brightness) > 0.0005) seg.grade = { brightness: rush.brightness };
    if (rush.mirror) seg.flipH = true;
  }
  // Mots de la voix recalés sur la vidéo coupée (sous-titres).
  const words = cut && inp.words
    ? inp.words.filter((w) => w.endSec > t0 && w.startSec < full - t1).map((w) => ({ ...w, startSec: Math.max(0, w.startSec - t0), endSec: Math.min(D, w.endSec - t0) }))
    : inp.words;
  const overlays: SegOverlay[] = [];
  const captions: EditCaption[] = [];

  const base = doc.base ?? DEMO_DURATION;
  for (const el of doc.elements) {
    const [s, e] = resolveWindow(el.anchor, D, base);
    if (el.kind === "text") {
      const given = Object.prototype.hasOwnProperty.call(inp.values, el.id) ? inp.values[el.id] : "";
      const text = el.variable ? (typeof given === "string" ? given : "").trim() || el.style.text : el.style.text;
      if (!text.trim()) continue;
      captions.push({ ...el.style, text, startSec: s, endSec: e });
    } else if (el.kind === "subtitles") {
      if (words?.length) captions.push(...subtitleCaptions(el, words, [s, e]));
    } else {
      const mid = inp.imageMaterials[el.id];
      if (!mid) continue;
      const hPct = (el.width / el.aspect) * (9 / 16); // % de la hauteur d'un cadre 9:16
      overlays.push({
        materialId: mid, x: el.x, y: el.y, width: el.width, height: Math.round(hPct * 100) / 100,
        startSec: s, endSec: e, opacity: el.opacity, borderRadius: el.borderRadius,
        shape: el.shape === "circle" ? "circle" : "rect", enter: el.enter, exit: el.exit, zIndex: 10,
      });
    }
  }
  if (doc.hook) {
    const hp = hookPrimitives(doc.hook);
    Object.assign(seg, hp.seg);
    overlays.push(...hp.overlays);
  }
  if (overlays.length) seg.overlays = overlays;
  return { aspect: "9:16", segments: [seg], captions, ...(inp.label ? { label: inp.label } : {}) };
}

/* ── Fabrique d'éléments (valeurs par défaut de l'éditeur) ───────────────── */

export const newId = () => Math.random().toString(36).slice(2, 10);
export function newText(over: Partial<TextStyle> = {}, variable?: string): TplText {
  return {
    id: newId(), kind: "text", anchor: { mode: "start", offset: 0, duration: 3 },
    style: { text: variable ? "Ta caption ici" : "Nouveau texte", ...INSTA_TEXT_STYLE, x: 50, y: 22, ...over },
    ...(variable ? { variable: { name: variable } } : {}),
  };
}
export function newSubtitles(over: Partial<TextStyle> = {}): TplSubs {
  return {
    id: newId(), kind: "subtitles", anchor: { mode: "full", offset: 0, duration: 10 }, mode: "karaoke", maxWords: 3,
    style: { text: "", font: "spartan", fontWeight: 900, fontSize: 74, color: "#ffffff", strokeColor: "#000000", strokeWidth: 9, highlightColor: "#facc15", textTransform: "uppercase", x: 50, y: 68, ...over },
  };
}
