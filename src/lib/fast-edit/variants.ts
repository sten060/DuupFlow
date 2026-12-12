// src/lib/fast-edit/variants.ts
//
// ── VARIANTES FAST EDIT : « l'IA décide, le moteur exécute » ─────────────────
// Une variante = le MÊME template décliné visuellement (couleurs, fond, police,
// taille, position légère, style des sous-titres). L'IA ne touche jamais la
// vidéo : elle écrit des FICHES (JSON) que ce module VALIDE puis APPLIQUE au
// template avant le rendu. Aucune dépendance serveur (importable côté client
// pour les aperçus).
//
// LISTE FERMÉE — ce qu'une fiche peut changer, et dans quelles bornes :
//   · couleur du texte / du fond : uniquement la PALETTE ci-dessous ;
//   · type de fond : aucun / bandeau / bloc arrondi / bloc carré ;
//   · police : uniquement dans la MÊME FAMILLE que l'originale (grasse reste
//     grasse : la graisse n'est jamais changée) ;
//   · taille : ±15 % ; position : ±6 % du cadre, toujours en zone sûre ;
//   · sous-titres : couleur du mot actif + mode (karaoké / mot à mot / phrase).
// Interdit : le nombre de textes, leur ancrage dans le temps, les images, le
// hook. Toute valeur hors liste est REMPLACÉE par une valeur autorisée.
// Variante n°1 = le template tel quel ; les fiches font les suivantes.

import { FONT_CATALOG, type CaptionFont } from "@/lib/ai-editor/font-catalog";
import type { TemplateDoc, TplElement, TextStyle, SubMode } from "./template-doc";

export const MAX_VARIANTS = 10;

/** Palette autorisée (texte ET fond). */
export const PALETTE = {
  white: "#FFFFFF", black: "#111111", yellow: "#FFD60A", red: "#FF3B30",
  pink: "#FF4FA3", purple: "#8B5CF6", blue: "#2F80ED", cyan: "#22D3EE",
  green: "#22C55E", orange: "#FF8A00", cream: "#FFF4D6", navy: "#14213D",
  // Teintes douces (Sten 12/12) : réservées au directeur artistique IA.
  grey: "#8E8E93", sand: "#E8DCC4", burgundy: "#7B1E2E", forest: "#1E4D3B", rose: "#F4A7BE",
} as const;
/** Couleurs SOBRES (neutres + teintes profondes ou douces). Le reste = vives. */
export const SOBER: ReadonlySet<string> = new Set(["white", "black", "navy", "grey", "cream", "sand", "burgundy", "forest"]);
export type PaletteKey = keyof typeof PALETTE;
export const PALETTE_KEYS = Object.keys(PALETTE) as PaletteKey[];

export const BG_KINDS = ["none", "band", "rounded", "square"] as const;
export type BgKind = (typeof BG_KINDS)[number];
export const SUB_MODES: SubMode[] = ["karaoke", "wordByWord", "phrase"];

export const BOUNDS = { scale: 0.15, move: 6 } as const;
/** Zone sûre (centre du texte, % du cadre 9:16) : hors interface TikTok/Reels. */
export const SAFE = { xMin: 10, xMax: 90, yMin: 12, yMax: 80 } as const;

export type SheetEl = {
  color: PaletteKey;
  bg: BgKind;
  bgColor?: PaletteKey;
  font?: CaptionFont;
  scale: number;   // 0.85 – 1.15
  dx: number;      // −6 … +6 (% du cadre)
  dy: number;
  highlight?: PaletteKey;  // sous-titres
  subMode?: SubMode;       // sous-titres
  /** Garder tel quel le dessin d'origine (couleur, fond, marges) : seuls la
   *  police et le mot actif changent (sous-titres des looks). */
  keep?: boolean;
  /** Fond LIGNE PAR LIGNE (bandes collées qui épousent chaque ligne, comme le
   *  texte natif Instagram) au lieu d'un bloc unique. */
  lines?: boolean;
};
export type VariantSheet = { els: Record<string, SheetEl>; captions?: Record<string, string> };

/* ── Couleurs : luminance et contraste (WCAG) ─────────────────────────────── */

export function hexLum(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
export const contrast = (l1: number, l2: number) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
/** Couleur de contour lisible pour un texte de cette couleur. */
export const outlineFor = (textHex: string) => (hexLum(textHex) > 0.4 ? "#000000" : "#FFFFFF");

/** Clé de palette la plus proche d'une couleur quelconque (pour décrire l'original). */
export function nearestPalette(hex: string | undefined): PaletteKey {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return "white";
  const n = parseInt(m[1], 16), rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  let best: PaletteKey = "white", d = Infinity;
  for (const k of PALETTE_KEYS) {
    const p = parseInt(PALETTE[k].slice(1), 16), q = [(p >> 16) & 255, (p >> 8) & 255, p & 255];
    const dist = (rgb[0] - q[0]) ** 2 + (rgb[1] - q[1]) ** 2 + (rgb[2] - q[2]) ** 2;
    if (dist < d) { d = dist; best = k; }
  }
  return best;
}

/* ── Éléments déclinables ─────────────────────────────────────────────────── */

type StyledEl = Extract<TplElement, { kind: "text" | "subtitles" }>;
export const styledElements = (doc: TemplateDoc): StyledEl[] =>
  doc.elements.filter((e): e is StyledEl => e.kind === "text" || e.kind === "subtitles");

const fontGroup = (f: string | undefined) => (f && f in FONT_CATALOG ? FONT_CATALOG[f as CaptionFont].group : "sans");
/** Polices autorisées pour un élément : la même famille que la sienne. */
export function fontsFor(style: TextStyle): CaptionFont[] {
  const g = fontGroup(style.font ?? "sans");
  return (Object.keys(FONT_CATALOG) as CaptionFont[]).filter((k) => FONT_CATALOG[k].group === g);
}

/** Signature de STRUCTURE du template : des fiches faites pour une autre
 *  structure (texte ajouté/supprimé) ne sont plus réutilisées. */
export function structureSig(doc: TemplateDoc): string {
  return styledElements(doc).map((e) => `${e.id}:${e.kind}`).join("|");
}

/** Description courte de l'original pour un élément (envoyée à l'IA). */
export function describeEl(e: StyledEl) {
  const s = e.style;
  const bg: BgKind = s.background && s.background !== "none" ? ((s.borderRadius ?? 0) > 6 ? "rounded" : "square") : "none";
  return {
    id: e.id, kind: e.kind, sample: e.kind === "text" ? s.text.slice(0, 60) : "(sous-titres)",
    color: nearestPalette(s.color), bg, bgColor: bg === "none" ? null : nearestPalette(s.background),
    font: s.font ?? "sans", fontsAllowed: fontsFor(s), size: s.fontSize ?? 62,
    x: Math.round(s.x ?? 50), y: Math.round(s.y ?? 50),
    ...(e.kind === "subtitles" ? { subMode: e.mode, highlight: nearestPalette(s.highlightColor ?? "#facc15") } : {}),
  };
}

/* ── Validation d'une fiche brute (IA) ────────────────────────────────────── */

const isPal = (v: unknown): v is PaletteKey => typeof v === "string" && v in PALETTE;
const n = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Couleur de texte lisible sur ce fond (garde la demandée si elle l'est). */
function readableOn(bg: PaletteKey, want: PaletteKey): PaletteKey {
  const lb = hexLum(PALETTE[bg]);
  if (contrast(hexLum(PALETTE[want]), lb) >= 3) return want;
  return contrast(1, lb) >= contrast(hexLum(PALETTE.black), lb) ? "white" : "black";
}

/** Une fiche brute → fiche VALIDE pour ce template (rien hors liste ne passe). */
export function sanitizeSheet(doc: TemplateDoc, raw: unknown): VariantSheet {
  const r = (raw ?? {}) as { elements?: unknown; captions?: unknown };
  const list = Array.isArray(r.elements) ? (r.elements as Record<string, unknown>[]) : [];
  const byId = new Map(list.filter((x) => x && typeof x === "object").map((x) => [String(x.id), x]));
  const els: Record<string, SheetEl> = {};
  for (const e of styledElements(doc)) {
    const o = byId.get(e.id) ?? {};
    const orig = describeEl(e);
    const bg: BgKind = BG_KINDS.includes(o.background as BgKind) ? (o.background as BgKind) : orig.bg;
    let color: PaletteKey = isPal(o.textColor) ? o.textColor : orig.color;
    let bgColor: PaletteKey | undefined;
    if (bg !== "none") {
      bgColor = isPal(o.backgroundColor) ? o.backgroundColor : (orig.bgColor ?? (hexLum(PALETTE[color]) > 0.4 ? "black" : "white"));
      if (bgColor === color) bgColor = hexLum(PALETTE[color]) > 0.4 ? "black" : "white";
      color = readableOn(bgColor, color);
    }
    const allowed = fontsFor(e.style);
    const font = typeof o.font === "string" && (allowed as string[]).includes(o.font) ? (o.font as CaptionFont) : undefined;
    const el: SheetEl = {
      color, bg, ...(bgColor ? { bgColor } : {}), ...(font ? { font } : {}),
      scale: Math.round(clamp(1 + n(o.sizePct) / 100, 1 - BOUNDS.scale, 1 + BOUNDS.scale) * 100) / 100,
      dx: Math.round(clamp(n(o.moveX), -BOUNDS.move, BOUNDS.move)),
      dy: Math.round(clamp(n(o.moveY), -BOUNDS.move, BOUNDS.move)),
    };
    if (e.kind === "subtitles") {
      el.highlight = isPal(o.highlightColor) && o.highlightColor !== color ? o.highlightColor : (orig.highlight ?? "yellow");
      if (el.highlight === color) el.highlight = color === "yellow" ? "cyan" : "yellow";
      el.subMode = SUB_MODES.includes(o.subtitleMode as SubMode) ? (o.subtitleMode as SubMode) : e.mode;
    }
    els[e.id] = el;
  }
  const captions: Record<string, string> = {};
  const capList = Array.isArray(r.captions) ? (r.captions as Record<string, unknown>[]) : [];
  for (const c of capList) {
    const id = String(c?.id ?? "");
    const el = doc.elements.find((x) => x.id === id);
    const text = typeof c?.text === "string" ? c.text.trim().slice(0, 200) : "";
    if (el?.kind === "text" && el.variable && text) captions[id] = text;
  }
  return { els, ...(Object.keys(captions).length ? { captions } : {}) };
}

/** Fiche « identité » (le template tel quel), pour l'unicité. */
function identitySheet(doc: TemplateDoc): VariantSheet {
  return sanitizeSheet(doc, { elements: styledElements(doc).map((e) => ({ id: e.id })) });
}
const sigOf = (s: VariantSheet) => JSON.stringify(Object.keys(s.els).sort().map((k) => [k, s.els[k]]));

/** Deux variantes jamais identiques (ni entre elles, ni avec l'original) :
 *  un doublon voit la couleur de son 1er texte passer à la suivante lisible. */
export function ensureDistinct(doc: TemplateDoc, sheets: VariantSheet[]): VariantSheet[] {
  const seen = new Set([sigOf(identitySheet(doc))]);
  const out: VariantSheet[] = [];
  for (const sh of sheets) {
    const s: VariantSheet = { ...sh, els: Object.fromEntries(Object.entries(sh.els).map(([k, v]) => [k, { ...v }])) };
    const first = Object.keys(s.els)[0];
    for (let i = 0; first && seen.has(sigOf(s)) && i < PALETTE_KEYS.length * 4; i++) {
      const el = s.els[first];
      if (i % 4 === 3) { el.bg = BG_KINDS[(BG_KINDS.indexOf(el.bg) + 1) % BG_KINDS.length]; if (el.bg !== "none") el.bgColor = el.bgColor ?? "black"; else delete el.bgColor; }
      const next = PALETTE_KEYS[(PALETTE_KEYS.indexOf(el.color) + 1) % PALETTE_KEYS.length];
      el.color = el.bg !== "none" && el.bgColor ? readableOn(el.bgColor, next) : next;
      if (el.bgColor === el.color) el.bgColor = hexLum(PALETTE[el.color]) > 0.4 ? "black" : "white";
    }
    seen.add(sigOf(s));
    out.push(s);
  }
  return out;
}

/** Fiche tirée au hasard DANS LES MÊMES RÈGLES — secours si l'IA ne répond pas. */
export function randomSheet(doc: TemplateDoc, rnd: () => number = Math.random): VariantSheet {
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  return sanitizeSheet(doc, {
    elements: styledElements(doc).map((e) => ({
      id: e.id, textColor: pick(PALETTE_KEYS), background: pick(BG_KINDS), backgroundColor: pick(PALETTE_KEYS),
      font: pick(fontsFor(e.style)), sizePct: Math.round((rnd() * 2 - 1) * 12),
      moveX: Math.round((rnd() * 2 - 1) * 4), moveY: Math.round((rnd() * 2 - 1) * 4),
      highlightColor: pick(PALETTE_KEYS), subtitleMode: pick(SUB_MODES),
    })),
  });
}

/* ── Application : fiche → template décliné ───────────────────────────────── */

const inSafe = (v: number, lo: number, hi: number, orig: number) => clamp(v, Math.min(lo, orig), Math.max(hi, orig));

function styleWith(s: TextStyle, el: SheetEl): TextStyle {
  const size = Math.round((s.fontSize ?? 62) * el.scale);
  const color = PALETTE[el.color];
  const out: TextStyle = {
    ...s, color, fontSize: size,
    ...(s.wrapWidth ? { wrapWidth: Math.round(s.wrapWidth * el.scale) } : {}),
    ...(el.font ? { font: el.font } : {}),
    x: Math.round(inSafe((s.x ?? 50) + el.dx, SAFE.xMin, SAFE.xMax, s.x ?? 50) * 10) / 10,
    y: Math.round(inSafe((s.y ?? 50) + el.dy, SAFE.yMin, SAFE.yMax, s.y ?? 50) * 10) / 10,
  };
  // Le fond : remplacé en entier (pas de mélange avec les réglages d'origine).
  for (const k of ["background", "backgroundOpacity", "borderRadius", "padding", "paddingX", "paddingY", "minBoxWidth", "minBoxHeight", "boxShape", "style"] as const) delete out[k];
  if (el.bg === "none") {
    out.background = "none";
    out.strokeColor = outlineFor(color);
    out.strokeWidth = Math.max(s.strokeWidth ?? 0, Math.round(size * 0.1));
  } else {
    out.background = PALETTE[el.bgColor ?? "black"];
    out.backgroundOpacity = 1;
    out.strokeWidth = 0;
    // Sur un fond, pas d'ombre portée : elle salit le texte (bavure sombre).
    delete out.shadowColor; delete out.shadowBlur; delete out.shadowOffset;
    if (el.lines) {
      // LIGNE PAR LIGNE (prioritaire, Sten 12/12) : une bande par ligne, les
      // bandes se touchent (aucune coupure), chacune à la largeur de SA ligne
      // → beaucoup moins de surface couverte qu'un bloc : vidéo moins encombrée.
      out.boxShape = "lines";
      out.paddingX = Math.round(size * 0.3);
      out.paddingY = Math.round(size * 0.16);
      out.borderRadius = el.bg === "rounded" ? Math.round(size * 0.22) : Math.round(size * 0.06);
    } else {
      // BLOC unique ajusté au texte : marges égales, pas de surplus (même avec
      // un emoji en bout de ligne — render.ts → emojiInk).
      out.boxShape = "block";
      out.paddingX = Math.round(size * 0.32);
      out.paddingY = Math.round(size * 0.28);
      out.borderRadius = el.bg === "rounded" ? Math.round(size * 0.45) : 0;
    }
    if (el.bg === "band") out.minBoxWidth = 1080; // bandeau pleine largeur
  }
  return out;
}

/** Dessin d'origine gardé ; seules la police et la TAILLE de la zone changent. */
function keptStyle(s: TextStyle, el: SheetEl): TextStyle {
  if (el.scale === 1) return { ...s, ...(el.font ? { font: el.font } : {}) };
  return {
    ...s, ...(el.font ? { font: el.font } : {}),
    fontSize: Math.round((s.fontSize ?? 62) * el.scale),
    ...(s.wrapWidth ? { wrapWidth: Math.round(s.wrapWidth * el.scale) } : {}),
  };
}

/** Le template décliné selon une fiche (structure, timing, images, hook intacts). */
export function applySheet(doc: TemplateDoc, sheet: VariantSheet): TemplateDoc {
  return {
    ...doc,
    elements: doc.elements.map((e) => {
      if (e.kind !== "text" && e.kind !== "subtitles") return e;
      const el = sheet.els[e.id];
      if (!el) return e;
      const style = el.keep ? keptStyle(e.style, el) : styleWith(e.style, el);
      if (e.kind === "subtitles") {
        if (el.highlight) style.highlightColor = PALETTE[el.highlight];
        return { ...e, style, mode: el.subMode ?? e.mode };
      }
      return { ...e, style };
    }),
  };
}

/** Fiches enregistrées avec un template (signées par sa structure). */
export type StoredVariants = { sig: string; sheets: VariantSheet[]; at: string; by: "ai" | "random" };

export function cleanStoredVariants(doc: TemplateDoc, raw: unknown): StoredVariants | null {
  const r = raw as Partial<StoredVariants> | null;
  if (!r || r.sig !== structureSig(doc) || !Array.isArray(r.sheets)) return null;
  const sheets = r.sheets.slice(0, MAX_VARIANTS).map((s) => {
    // Re-validation (une fiche stockée est relue comme une fiche brute).
    const els = (s as VariantSheet)?.els ?? {};
    return sanitizeSheet(doc, {
      elements: Object.entries(els).map(([id, v]) => ({
        id, textColor: v.color, background: v.bg, backgroundColor: v.bgColor, font: v.font,
        sizePct: Math.round((n(v.scale, 1) - 1) * 100), moveX: v.dx, moveY: v.dy,
        highlightColor: v.highlight, subtitleMode: v.subMode,
      })),
    });
  });
  return { sig: r.sig, sheets, at: String(r.at ?? ""), by: r.by === "random" ? "random" : "ai" };
}

/* ── LOOKS DESSINÉS À LA MAIN (décision Sten 12/12) ───────────────────────────
 * L'IA laissée libre mélangeait couleurs, fonds, polices cartoon, tailles et
 * positions texte par texte : des variantes criardes. Désormais une variante
 * = UN look de cette liste, appliqué à TOUS les textes de la vidéo (une seule
 * direction artistique par vidéo). Position et graisse ne bougent plus ; la
 * police ne change que vers une police sobre de la même famille. L'IA ne sert
 * plus qu'à reformuler les captions (« Varier la caption »). */
type Look = {
  key: string;
  text: { color: PaletteKey; bg: BgKind; bgColor?: PaletteKey };
  /** Sous-titres : texte nu avec contour + couleur du mot actif. */
  sub: { color: PaletteKey; highlight: PaletteKey };
};
export const LOOKS: Look[] = [
  { key: "native-white",  text: { color: "white", bg: "none" },                      sub: { color: "white", highlight: "yellow" } },
  { key: "black-block",   text: { color: "white", bg: "rounded", bgColor: "black" },  sub: { color: "white", highlight: "cyan" } },
  { key: "white-block",   text: { color: "black", bg: "rounded", bgColor: "white" },  sub: { color: "white", highlight: "green" } },
  { key: "yellow-block",  text: { color: "black", bg: "rounded", bgColor: "yellow" }, sub: { color: "white", highlight: "yellow" } },
  { key: "native-yellow", text: { color: "yellow", bg: "none" },                     sub: { color: "yellow", highlight: "white" } },
  { key: "red-block",     text: { color: "white", bg: "square", bgColor: "red" },     sub: { color: "white", highlight: "red" } },
  { key: "blue-block",    text: { color: "white", bg: "rounded", bgColor: "blue" },   sub: { color: "white", highlight: "cyan" } },
  { key: "navy-block",    text: { color: "white", bg: "square", bgColor: "navy" },    sub: { color: "white", highlight: "pink" } },
  { key: "purple-block",  text: { color: "white", bg: "rounded", bgColor: "purple" }, sub: { color: "white", highlight: "purple" } },
  { key: "orange-block",  text: { color: "black", bg: "rounded", bgColor: "orange" }, sub: { color: "white", highlight: "orange" } },
];

/** Mot actif des sous-titres : une couleur franche par variante. */
const SUB_HIGHLIGHTS: PaletteKey[] = ["yellow", "cyan", "green", "pink", "orange", "red", "purple", "blue", "white"];

/**
 * ── TAILLE DES ZONES DE TEXTE (règles Sten, 12/12/2026) ─────────────────────
 * 1. Chaque variante change LÉGÈREMENT la taille des zones (± 10 % max) pour
 *    des variantes plus distinctes.
 * 2. Fond AJOUTÉ sur une zone qui n'en avait pas : on RÉDUIT en priorité (le
 *    fond grossit la zone ; jamais d'agrandissement dans ce cas).
 * 3. HIÉRARCHIE : une zone plus grande qu'une autre sur le template reste plus
 *    grande sur la variante (si elle rétrécit, la plus petite rétrécit encore
 *    plus) ; deux zones de même taille restent de même taille.
 */
const SIZE_STEPS = [0.94, 1.06, 0.9, 1.1, 0.97, 1.03] as const;
const SIZE_MIN = 0.86, SIZE_MAX = 1.1;
/** Réduction quand un fond est ajouté : compense le padding du fond. */
const ADDED_BG_SHRINK = 0.92;

function sizeScales(els: StyledEl[], base: number, addedBg: (e: StyledEl) => boolean): Record<string, number> {
  const scale: Record<string, number> = {};
  for (const e of els) {
    const f = addedBg(e) ? Math.min(base, 1) * ADDED_BG_SHRINK : base;
    scale[e.id] = clamp(f, SIZE_MIN, SIZE_MAX);
  }
  // Hiérarchie : on parcourt du plus grand au plus petit (taille d'origine).
  const sz = (e: StyledEl) => e.style.fontSize ?? 62;
  const sorted = [...els].sort((a, b) => sz(b) - sz(a));
  for (let i = 1; i < sorted.length; i++) {
    const big = sorted[i - 1], small = sorted[i];
    if (sz(small) === sz(big)) { scale[small.id] = scale[big.id] = Math.min(scale[small.id], scale[big.id]); continue; }
    // Plus petite à l'origine → ne grossit jamais plus que la grande : l'écart
    // d'origine est gardé ou creusé (si la grande rétrécit, la petite aussi).
    if (scale[small.id] > scale[big.id]) scale[small.id] = scale[big.id];
  }
  for (const k in scale) scale[k] = Math.round(scale[k] * 1000) / 1000;
  return scale;
}

/** Polices SOBRES par famille (jamais de cartoon) ; script / serif : on garde l'originale. */
const CLEAN_FONTS: Partial<Record<string, CaptionFont[]>> = {
  sans: ["sans", "grotesk", "geometric", "dmsans", "figtree"],
  display: ["heavy", "condensed", "oswald"],
};

/** Petit hachage stable (même template → mêmes looks d'une série à l'autre). */
function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Le look le plus proche de l'original (à ne pas reproposer en variante). */
function originalLookKey(doc: TemplateDoc): string | null {
  const first = styledElements(doc).find((e) => e.kind === "text") ?? styledElements(doc)[0];
  if (!first) return null;
  const o = describeEl(first);
  const hit = LOOKS.find((l) => first.kind === "text"
    ? l.text.color === o.color && (l.text.bg === "none") === (o.bg === "none") && (l.text.bgColor ?? null) === (o.bgColor ?? null)
    : l.sub.color === o.color && l.sub.highlight === o.highlight);
  return hit?.key ?? null;
}

/** Tirage pseudo-aléatoire reproductible à partir d'une graine (mulberry32). */
function rngFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = <T,>(a: readonly T[], rnd: () => number): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

/** Couleurs d'un texte SANS fond (lisibles grâce au contour automatique). */
const NOBG_COLORS: PaletteKey[] = ["white", "yellow", "cyan", "green", "pink", "orange", "red"];
/** Couples texte / fond pour un texte AVEC fond. */
const BG_PAIRS = LOOKS.filter((l) => l.text.bg !== "none").map((l) => ({ color: l.text.color, bgColor: l.text.bgColor! }));

export type GroupStyle = { color: PaletteKey; bg: BgKind; bgColor?: PaletteKey };
const gsKey = (g: GroupStyle) => `${g.color}/${g.bg}/${g.bgColor ?? "-"}`;
/** Couleur qui saute aux yeux : celle du texte nu, ou celle du fond. */
const dominant = (g: GroupStyle) => (g.bg === "none" ? g.color : g.bgColor!);

export type ArtGroup = { orig: GroupStyle; ids: string[] };
/** Zones de texte regroupées par style d'origine (couleur + fond). */
export function artGroups(doc: TemplateDoc): ArtGroup[] {
  const groups = new Map<string, ArtGroup>();
  for (const e of styledElements(doc)) {
    if (e.kind !== "text") continue;
    const o = describeEl(e);
    const g: GroupStyle = { color: o.color, bg: o.bg, ...(o.bgColor ? { bgColor: o.bgColor } : {}) };
    const k = gsKey(g);
    if (!groups.has(k)) groups.set(k, { orig: g, ids: [] });
    groups.get(k)!.ids.push(e.id);
  }
  return [...groups.values()];
}

/** CATALOGUE fermé des styles de zone : le directeur artistique (IA) ne
 *  choisit QUE là-dedans — jamais de couleur inventée. */
const AI_NOBG: PaletteKey[] = ["cream", "rose", "sand", "grey"];
const AI_PAIRS: { color: PaletteKey; bgColor: PaletteKey }[] = [
  { bgColor: "grey", color: "white" }, { bgColor: "cream", color: "black" }, { bgColor: "sand", color: "black" },
  { bgColor: "burgundy", color: "white" }, { bgColor: "forest", color: "white" }, { bgColor: "rose", color: "black" },
  { bgColor: "white", color: "navy" }, { bgColor: "pink", color: "white" }, { bgColor: "red", color: "white" },
];
export const STYLE_OPTIONS: { id: string; style: GroupStyle }[] = [
  ...[...NOBG_COLORS, ...AI_NOBG].map((c) => ({ id: `sans-fond:${c}`, style: { color: c, bg: "none" as BgKind } })),
  ...[...BG_PAIRS, ...AI_PAIRS].map((p) => ({ id: `fond:${p.bgColor}/texte:${p.color}`, style: { color: p.color, bg: "rounded" as BgKind, bgColor: p.bgColor } })),
].filter((o, i, all) => all.findIndex((x) => x.id === o.id) === i);

/** Nombre de couleurs VIVES (distinctes) d'une variante : sa « recette ». */
export function vividCount(styles: GroupStyle[]): number {
  const v = new Set<string>();
  for (const g of styles) {
    if (!SOBER.has(g.color)) v.add(g.color);
    if (g.bg !== "none" && g.bgColor && !SOBER.has(g.bgColor)) v.add(g.bgColor);
  }
  return v.size;
}
export const familyOf = (c: string) => (SOBER.has(c) ? "sobre" : "vive");

/** CERCLES : combien de couleurs vives EN PLUS du template la variante n°i
 *  (0 = la plus proche) a le droit d'ajouter, selon la taille de la série.
 *  2–3 variantes : aucune ; 4–6 : les 2 dernières +1 ; 7–10 : 3 premières
 *  +0, puis +1, les 2 dernières +2. */
export function extraVivid(i: number, n: number): number {
  if (n <= 3) return 0;
  if (n <= 6) return i >= n - 2 ? 1 : 0;
  return i < 3 ? 0 : i >= n - 2 ? 2 : 1;
}
const OPTION_BY_ID = new Map(STYLE_OPTIONS.map((o) => [o.id, o.style]));

/** Convertit le choix de l'IA (un id du catalogue par groupe) en styles, en
 *  gardant la FORME du fond d'origine. null = choix hors règles. */
export function pickFromIds(gl: ArtGroup[], ids: unknown): GroupStyle[] | null {
  if (!Array.isArray(ids) || ids.length !== gl.length) return null;
  const out: GroupStyle[] = [];
  for (const [k, id] of ids.entries()) {
    const st = typeof id === "string" ? OPTION_BY_ID.get(id) : undefined;
    if (!st) return null;
    const ob = gl[k].orig.bg;
    out.push(st.bg === "none" ? { ...st } : { ...st, bg: ob !== "none" ? ob : "rounded" });
  }
  // Règle : deux groupes n'ont jamais la même couleur dominante.
  if (new Set(out.map(dominant)).size !== out.length) return null;
  return out;
}

/**
 * ── LES VARIANTES = LA LOGIQUE DU TEMPLATE, D'AUTRES COULEURS ──────────────
 * Règles (Sten, 12/12/2026) — « du copié-collé tout en faisant des variantes » :
 * 1. Les zones de texte sont regroupées par STYLE D'ORIGINE (couleur + fond).
 *    Deux zones identiques sur le template restent identiques entre elles.
 * 2. Template à UN seul style : un look de LOOKS pour toutes les zones (il
 *    peut ajouter ou retirer le fond → règle de taille « fond ajouté »).
 * 3. Template à PLUSIEURS styles : chaque groupe tire SON style au hasard,
 *    indépendamment des autres — AVEC ou SANS fond, couleur libre (c'est le
 *    principe d'une variante ; Sten 12/12 : « la liste peut être avec ou
 *    sans fond, les % aussi ») — mais les groupes restent DIFFÉRENTS entre
 *    eux : jamais la même couleur dominante sur deux groupes.
 * 4. Aléatoire à CHAQUE lancement (graine = template + lancement), jamais
 *    deux variantes identiques dans une série, jamais une copie de l'original.
 */
export function curatedSheets(doc: TemplateDoc, count: number, seedKey: string, picks?: (GroupStyle[] | null)[]): VariantSheet[] {
  const els = styledElements(doc);
  if (!els.length || count <= 0) return [];
  const rnd = rngFrom(hashStr(seedKey));

  const gl = artGroups(doc);
  const origSig = gl.map((g) => gsKey(g.orig)).join("+");

  /** Un tirage de styles pour tous les groupes (null si impossible à rendre distinct). */
  const draw = (): GroupStyle[] | null => {
    if (gl.length <= 1) {
      const skip = originalLookKey(doc);
      const look = shuffle(LOOKS.filter((l) => l.key !== skip), rnd)[0];
      return gl.map(() => ({ ...look.text }));
    }
    const used = new Set<PaletteKey>(); // couleurs « dominantes » déjà prises (texte nu ou fond)
    const out: GroupStyle[] = [];
    for (const g of gl) {
      if (rnd() < 0.5) {
        const c = shuffle(NOBG_COLORS, rnd).find((k) => !used.has(k));
        if (!c) return null;
        used.add(c); out.push({ color: c, bg: "none" });
      } else {
        const p = shuffle(BG_PAIRS, rnd).find((q) => !used.has(q.bgColor) && (q.color === "white" || q.color === "black" || !used.has(q.color)));
        if (!p) return null;
        used.add(p.bgColor); out.push({ color: p.color, bg: g.orig.bg !== "none" ? g.orig.bg : (rnd() < 0.7 ? "rounded" : "square"), bgColor: p.bgColor });
      }
    }
    return out;
  };

  const seen = new Set<string>([origSig]);
  const fontStart = Math.floor(rnd() * 16);
  const out: VariantSheet[] = [];
  for (let i = 0; i < count; i++) {
    // 1) Le choix du directeur artistique (IA), s'il respecte les règles.
    let pick: GroupStyle[] | null = null;
    const ai = picks?.[i];
    if (ai && ai.length === gl.length) {
      const sig = ai.map(gsKey).join("+");
      if (!seen.has(sig)) { pick = ai; seen.add(sig); }
    }
    // 2) Sinon tirage au hasard dans les mêmes règles.
    for (let tries = 0; !pick && tries < 40; tries++) {
      const d = draw();
      if (!d) continue;
      const sig = d.map(gsKey).join("+");
      if (!seen.has(sig) || tries === 39) { pick = d; seen.add(sig); break; }
    }
    pick ??= gl.map((g) => g.orig);
    const styleOf = new Map<string, GroupStyle>();
    gl.forEach((g, k) => g.ids.forEach((id) => styleOf.set(id, pick![k])));

    const sheet: VariantSheet = { els: {} };
    const scales = sizeScales(els, SIZE_STEPS[Math.floor(rnd() * SIZE_STEPS.length)],
      (e) => e.kind === "text" && styleOf.get(e.id)!.bg !== "none" && describeEl(e).bg === "none");
    const hlStart = Math.floor(rnd() * SUB_HIGHLIGHTS.length);
    // FORME DU FOND (Sten 12/12) : « ligne par ligne » en priorité. La zone
    // avec fond la plus GROSSE (taille × longueur du texte) l'a toujours ;
    // les autres l'ont 2 fois sur 3, sinon un bloc → les deux formes peuvent
    // cohabiter, le bloc jamais sur la plus grosse zone.
    const withBg = els.filter((e) => e.kind === "text" && styleOf.get(e.id)!.bg !== "none" && styleOf.get(e.id)!.bg !== "band");
    const weight = (e: StyledEl) => (e.style.fontSize ?? 62) * scales[e.id] * Math.max(1, (e.kind === "text" ? e.style.text : "").length);
    const biggest = withBg.reduce<StyledEl | null>((a, e) => (!a || weight(e) > weight(a) ? e : a), null);
    const linesOf = new Set(withBg.filter((e) => e === biggest || rnd() < 0.67).map((e) => e.id));
    for (const e of els) {
      const orig = (e.style.font ?? "sans") as string;
      const fonts = CLEAN_FONTS[fontGroup(orig)];
      const font = fonts ? fonts[(fonts.indexOf(orig as CaptionFont) + 1 + fontStart + i) % fonts.length] : undefined;
      if (e.kind === "subtitles") {
        // Sous-titres : on garde LEUR dessin (couleur, fond, mode) — seuls le
        // mot actif, la police et la taille changent.
        const o = describeEl(e);
        const hls = SUB_HIGHLIGHTS.filter((c) => c !== o.color && c !== o.highlight);
        sheet.els[e.id] = {
          color: o.color, bg: o.bg, ...(o.bgColor ? { bgColor: o.bgColor } : {}), scale: scales[e.id], dx: 0, dy: 0,
          highlight: hls[(hlStart + i) % hls.length], subMode: e.mode, keep: true, ...(font ? { font } : {}),
        };
      } else {
        const t = styleOf.get(e.id)!;
        sheet.els[e.id] = { color: t.color, bg: t.bg, ...(t.bgColor ? { bgColor: t.bgColor } : {}), scale: scales[e.id], dx: 0, dy: 0, ...(font ? { font } : {}), ...(linesOf.has(e.id) ? { lines: true } : {}) };
      }
    }
    out.push(sheet);
  }
  return out;
}
