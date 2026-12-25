// Fast Edit — STYLES DuupFlow (templates de base, non modifiables).
//
// Chaque style est un TemplateDoc (format v2, voir template-doc.ts) : il se
// pose par-dessus n'importe quel rush. Leur caption est un TEXTE VARIABLE
// (« Caption ») que le user écrit au moment de générer. « Dupliquer et
// modifier » ouvre un style dans l'éditeur en tant que nouveau template perso.
//
// Module en construction (BETA) : voir src/app/dashboard/fast-edit.

import type { TemplateDoc, TplElement, Hook } from "./template-doc";

export type BaseStyle = { id: string; doc: TemplateDoc };

const FULL = { mode: "full", offset: 0, duration: 10 } as const;
let n = 0;
const id = (p: string) => `${p}${++n}`;

const caption = (style: Record<string, unknown>): TplElement => ({
  id: id("cap"), kind: "text", anchor: { ...FULL }, variable: { name: "Caption" },
  style: { text: "Ta caption ici", ...style },
});
const subs = (mode: "karaoke" | "wordByWord" | "phrase", maxWords: number, style: Record<string, unknown>): TplElement => ({
  id: id("sub"), kind: "subtitles", anchor: { ...FULL }, mode, maxWords, style: { text: "", ...style },
});
const doc = (hook: Hook | null, ...elements: TplElement[]): TemplateDoc => ({ v: 2, hook, elements });

// Pensés pour Instagram Reels (et TikTok) — pas de hook : le texte est là dès
// la 1re image. Zone sûre Insta : en-tête en haut (~12 %), légende + boutons
// en bas (~25 %) et colonne d'icônes à droite → textes entre y 18 et 68 et
// largeur de ligne ≤ 860 px, centrés. Polices du catalogue, choisies pour le
// short-form : Figtree (≈ Proxima Nova, le « Classic » d'Insta),
// Montserrat Black, Anton, DM Serif Display.
const SHADOW = { shadowColor: "#000000", shadowBlur: 18, shadowOffset: 3 };

export const FAST_EDIT_TEMPLATES: BaseStyle[] = [
  // Texte natif Instagram : fond blanc qui épouse chaque ligne.
  { id: "ig-classic", doc: doc(null,
    caption({ font: "figtree", fontWeight: 700, fontSize: 58, color: "#111111", style: "box", background: "#ffffff", boxShape: "lines", borderRadius: 14, paddingX: 26, paddingY: 12, lineHeight: 1.18, wrapWidth: 840, x: 50, y: 24 })) },
  // Gros titre de reel : capitales serrées, ombre douce, sans contour.
  { id: "ig-title", doc: doc(null,
    caption({ font: "grotesk", fontWeight: 900, fontSize: 76, color: "#ffffff", textTransform: "uppercase", lineHeight: 1.04, wrapWidth: 860, strokeColor: "none", ...SHADOW, shadowBlur: 24, x: 50, y: 30 })) },
  // Sous-titres karaoké : 3 mots, mot prononcé en jaune.
  { id: "ig-karaoke", doc: doc(null,
    subs("karaoke", 3, { font: "grotesk", fontWeight: 800, fontSize: 66, color: "#ffffff", textTransform: "uppercase", strokeColor: "#000000", strokeWidth: 8, highlightColor: "#ffd60a", lineHeight: 1.05, wrapWidth: 820, x: 50, y: 64 })) },
  // Un mot à la fois, énorme : rythme des reels « talking head ».
  { id: "ig-word", doc: doc(null,
    subs("wordByWord", 1, { font: "heavy", fontSize: 128, color: "#ffffff", textTransform: "uppercase", strokeColor: "none", ...SHADOW, shadowBlur: 26, x: 50, y: 66 })) },
  // Éditorial (beauté, mode, lifestyle) : titre serif + sous-titres discrets.
  { id: "ig-editorial", doc: doc(null,
    caption({ font: "dmserif", fontSize: 72, color: "#ffffff", lineHeight: 1.08, wrapWidth: 820, strokeColor: "none", ...SHADOW, x: 50, y: 26 }),
    subs("phrase", 6, { font: "figtree", fontWeight: 600, fontSize: 52, color: "#ffffff", strokeColor: "none", ...SHADOW, shadowBlur: 14, wrapWidth: 820, x: 50, y: 66 })) },
  // Podcast / face caméra : sous-titres sur bandeau noir translucide.
  { id: "ig-clean", doc: doc(null,
    subs("phrase", 5, { font: "figtree", fontWeight: 600, fontSize: 54, color: "#ffffff", style: "box", background: "#000000", backgroundOpacity: 0.62, boxShape: "lines", borderRadius: 12, paddingX: 24, paddingY: 12, lineHeight: 1.2, wrapWidth: 820, x: 50, y: 66 })) },
];

/** Bornes du module. */
/** uploadBytes : ~5 min de 4K iPhone (partagé navigateur + serveur).
 *  maxSec : durée max d'un rush = VARIANT_MAX_SEC du moteur (render.ts) — décision Sten 12/12 : on garde 90 s. */
/** rendersPerLaunch : vidéos max par lancement (montages × variantes). C'est AUSSI
 *  le plafond du téléchargement (conversion 720p/4K, suivi) : un seul chiffre. */
export const FAST_EDIT_LIMITS = { videos: 20, rendersPerLaunch: 120, variants: { min: 1, max: 10 }, uploadBytes: 2 * 1024 ** 3, maxSec: 90 } as const;

/* ── Tokens IA des variantes (estimation affichée avant lancement) ─────────────
 * Seule la reformulation des captions (« Varier la caption ») appelle Claude
 * (Sonnet 5.5) : 1 appel par template et par caption différente. Coût mesuré
 * (12/12) : ~0,5 c de base + ~0,25 c par variante, × la marge
 * (AI_EDITOR_CHAT_MARKUP, 2 par défaut). C'est un MAXIMUM affiché. */
export function fastEditTokenEstimateCents(calls: number, variants: number): number {
  if (calls <= 0 || variants < 2) return 0;
  const usdPerCall = 0.005 + 0.0025 * (variants - 1);
  return Math.ceil(calls * usdPerCall * 100 * 2);
}
