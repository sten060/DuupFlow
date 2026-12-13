// Éditeur — boîte à outils PARTAGÉE (Éditeur IA · éditeur manuel ET Fast Edit ·
// éditeur de template). Toute amélioration ici profite aux deux modules.
//
// Ce fichier : règles de placement/taille des textes (les mêmes que le moteur),
// rasterisation des textes par le MOTEUR (pixel-perfect) et pistes de timeline.

import { useEffect, useRef, useState } from "react";
import type { EditCaption } from "@/lib/ai-editor/plan-types";

export function clampN(v: number, lo: number, hi: number) { return Math.max(lo, Math.min(hi, v)); }

export function fmt(t: number): string {
  const s = Math.max(0, t);
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}.${Math.floor((s % 1) * 10)}`;
}

/* Texte affiché d'une caption (compteur → valeur finale, spans → concaténation). */
export function captionDisplayText(c: EditCaption): string {
  if (c.counter) return `${c.counter.prefix ?? ""}${c.counter.to}${c.counter.suffix ?? ""}`;
  if (Array.isArray(c.spans) && c.spans.length) return c.spans.map((s) => s.text).join(" ");
  return c.text ?? "";
}

/* Caption → version envoyée au rasteriseur d'aperçu (statique). */
export function captionForPreview(c: EditCaption): EditCaption {
  const out: EditCaption = { ...c };
  if (c.counter) { out.text = captionDisplayText(c); out.counter = undefined; out.spans = undefined; }
  return out;
}

/* Position EFFECTIVE d'une caption (centre, % du cadre) — la même règle que le
   moteur : x explicite sinon centré ; y explicite sinon dérivé du preset. */
export function capX(c: EditCaption): number { return c.x ?? 50; }
export function capY(c: EditCaption): number { return c.y ?? (c.position === "top" ? 14 : c.position === "center" ? 50 : 82); }
/* Taille effective (px @1080) — mêmes défauts que le panneau. */
export function capSize(c: EditCaption): number { return c.fontSize ?? (c.size === "s" ? 52 : c.size === "l" ? 92 : 70); }

/* ── « Styles » du panneau texte ──────────────────────────────────────────────
   Le moteur n'a que 3 styles de BASE (contour/fond/sticker) mais sait faire le
   néon (glow) et l'ombre sans contour : le panneau les expose comme des styles
   à part entière — c'est comme ça que le user les pense (cf. CapCut). */
export function captionStyleKey(c: EditCaption): string {
  if (c.style === "sticker") return "sticker";
  if (c.style === "box" || (typeof c.background === "string" && c.background.toLowerCase() !== "none")) return "box";
  if (c.glow) return "neon";
  const noStroke = String(c.strokeColor ?? "").toLowerCase() === "none" || (c.strokeWidth != null && c.strokeWidth <= 0);
  if (noStroke && c.shadowColor) return "shadow";
  return "outline";
}
export function applyCaptionStyle(cc: EditCaption, key: string): void {
  // On repart d'une base propre puis on pose UNIQUEMENT ce que le style demande.
  cc.glow = undefined; cc.shadowColor = undefined; cc.shadowBlur = undefined; cc.shadowOffset = undefined;
  cc.strokeColor = undefined; cc.strokeWidth = undefined;
  if (key === "sticker") { cc.style = "sticker"; }
  else if (key === "box") { cc.style = "box"; if (typeof cc.background !== "string" || cc.background.toLowerCase() === "none") cc.background = "#111111"; }
  else {
    cc.style = "outline"; cc.background = undefined;
    if (key === "neon") { cc.glow = { color: /^#[0-9a-f]{6}$/i.test(cc.color ?? "") ? cc.color! : "#22d3ee", intensity: 0.9 }; cc.strokeColor = "none"; }
    else if (key === "shadow") { cc.strokeColor = "none"; cc.shadowColor = "#000000"; cc.shadowBlur = 14; cc.shadowOffset = 5; }
  }
}

/* ── Cache de PNGs de captions (rasterisés par le moteur) ─────────────────────
   « Stale-while-revalidate » : pendant qu'on tape ou qu'on GLISSE une caption,
   on continue d'afficher le dernier PNG servi (avec sa position d'origine `ex/ey`
   pour que la scène puisse le décaler en CSS), et le PNG frais le remplace dès
   qu'il arrive. Sans ça, chaque frappe faisait clignoter le texte. */
/** `box` = contour RÉEL du texte dans le PNG (fractions 0..1 du cadre, pour la
 *  position ex/ey/es du PNG) : mesuré sur les pixels non transparents. C'est la
 *  zone cliquable et le cadre de sélection sur l'aperçu. */
export type PngBox = { l: number; t: number; r: number; b: number };
export type CapPng = { url: string | null; ex: number; ey: number; es: number; box?: PngBox | null };

/** Contour des pixels visibles d'une image (échantillonnée en petit : rapide). */
async function alphaBox(blob: Blob): Promise<PngBox | null> {
  try {
    const bmp = await createImageBitmap(blob);
    const k = 320 / Math.max(bmp.width, bmp.height);
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    const g = cv.getContext("2d", { willReadFrequently: true });
    if (!g) return null;
    g.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const d = g.getImageData(0, 0, w, h).data;
    let l = w, t = h, r = -1, b = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 10) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    }
    if (r < 0) return null;
    return { l: l / w, t: t / h, r: (r + 1) / w, b: (b + 1) / h };
  } catch { return null; }
}
/* Mémoire PARTAGÉE par toute la page (cartes de templates, éditeur…) et qui
   survit aux changements d'onglet : un texte déjà rasterisé n'est plus jamais
   redemandé au serveur pendant la visite, et deux cartes qui veulent le même
   texte au même moment partagent la même requête. On garde le Blob + son
   contour (pas l'objectURL : chaque instance crée et libère les siennes). */
type CapBlob = { blob: Blob; box: PngBox | null };
const sharedCaps = new Map<string, Promise<CapBlob>>();
function fetchCapBlob(key: string, cap: EditCaption, aspect: string): Promise<CapBlob> {
  const hit = sharedCaps.get(key);
  if (hit) { sharedCaps.delete(key); sharedCaps.set(key, hit); return hit; }
  const job = fetch("/api/ai-editor/edit/caption", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ caption: captionForPreview(cap), aspect }),
  }).then(async (r) => {
    if (!r.ok) throw new Error(String(r.status));
    const blob = await r.blob();
    return { blob, box: await alphaBox(blob) };
  });
  sharedCaps.set(key, job);
  job.catch(() => { if (sharedCaps.get(key) === job) sharedCaps.delete(key); });
  for (const k of sharedCaps.keys()) { if (sharedCaps.size <= 400) break; sharedCaps.delete(k); }
  return job;
}
/** `prefetch` : textes à rasteriser D'AVANCE (ex. les blocs de sous-titres
 *  d'un aperçu qui défilent pendant la lecture) — sans ça, un texte qui change
 *  plus vite que le débounce ne serait jamais servi. */
export function useCaptionPngs(captions: EditCaption[], aspect: string, prefetch: EditCaption[] = []): CapPng[] {
  const cache = useRef(new Map<string, string>()); // clé JSON → objectURL ("" = en cours)
  const boxes = useRef(new Map<string, PngBox | null>()); // objectURL → contour du texte
  const lastGood = useRef(new Map<number, { url: string; ex: number; ey: number; es: number; box?: PngBox | null }>()); // par index de caption
  const [, bump] = useState(0);
  const keyOf = (c: EditCaption) => JSON.stringify({ ...captionForPreview(c), startSec: 0, endSec: 0, aspect });
  const keys = captions.map(keyOf);
  const preKeys = prefetch.map(keyOf);

  // UN rendu en vol au plus PAR TEXTE (« slot ») : pendant un geste continu
  // (étirer, glisser, taper), on ne tue jamais le rendu en cours — sinon aucun
  // n'aboutissait avant la fin du geste. Dès qu'il revient, il s'affiche et on
  // part aussitôt sur la DERNIÈRE version voulue (« le plus récent gagne »).
  // Cadence naturelle = latence du serveur (~60–120 ms), sans gaspillage.
  const busy = useRef(new Map<string, string>());               // slot → clé en vol
  const fails = useRef(new Map<string, number>());              // clé → échecs
  const wanted = useRef<{ slot: string; key: string; cap: EditCaption }[]>([]);
  const alive = useRef(true);
  wanted.current = [
    ...captions.map((c, i) => ({ slot: `c${i}`, key: keys[i], cap: c })),
    ...prefetch.map((c, i) => ({ slot: `p${i}`, key: preKeys[i], cap: c })),
  ];

  const pumpRef = useRef<() => void>(() => {});
  pumpRef.current = () => {
    if (!alive.current) return;
    for (const { slot, key, cap } of wanted.current) {
      if (cache.current.get(key) || busy.current.has(slot) || (fails.current.get(key) ?? 0) >= 2) continue;
      busy.current.set(slot, key);
      void fetchCapBlob(key, cap, aspect).then(({ blob, box }) => {
        if (!alive.current) return;
        const url = URL.createObjectURL(blob);
        boxes.current.set(url, box);
        cache.current.set(key, url);
        evict();
      }).catch(() => {
        // Échec (réseau, 5xx) : 1 nouvelle tentative un peu plus tard.
        fails.current.set(key, (fails.current.get(key) ?? 0) + 1);
        if (alive.current) window.setTimeout(() => pumpRef.current(), 1500);
      }).finally(() => {
        busy.current.delete(slot);
        if (alive.current) { bump((n) => n + 1); pumpRef.current(); }
      });
    }
  };
  /** Garde la mémoire bornée : on libère les PNG qui ne servent plus. */
  const evict = () => {
    if (cache.current.size <= 80) return;
    const keep = new Set(wanted.current.map((w) => w.key));
    const keepUrls = new Set([...lastGood.current.values()].map((g) => g.url));
    for (const [k, url] of cache.current) {
      if (cache.current.size <= 60) break;
      if (keep.has(k) || keepUrls.has(url)) continue;
      cache.current.delete(k);
      if (url) { boxes.current.delete(url); URL.revokeObjectURL(url); }
    }
  };
  useEffect(() => {
    pumpRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(keys), JSON.stringify(preKeys)]);

  useEffect(() => {
    alive.current = true;
    const map = cache.current;
    return () => {
      alive.current = false;
      for (const url of map.values()) if (url) URL.revokeObjectURL(url);
    };
  }, []);

  return captions.map((c, i) => {
    const url = cache.current.get(keys[i]);
    const ex = capX(c), ey = capY(c), es = capSize(c);
    if (url) { const box = boxes.current.get(url) ?? null; lastGood.current.set(i, { url, ex, ey, es, box }); return { url, ex, ey, es, box }; }
    return lastGood.current.get(i) ?? { url: null, ex, ey, es }; // PNG périmé en attendant le frais
  });
}


/* ── PISTES de textes : deux textes qui se chevauchent dans le temps ne sont
   JAMAIS sur la même ligne — la timeline s'empile (façon CapCut). `lane` (choisi
   au drag vertical) est respecté quand c'est possible, sinon on pousse vers le
   bas ; les pistes vides sont compactées. ── */
export function capLanes(captions: EditCaption[]): { lanes: number[]; count: number } {
  const order = captions.map((_, i) => i).sort((a, b) => (captions[a].startSec - captions[b].startSec) || (a - b));
  const busy: Array<Array<[number, number]>> = []; // par piste : fenêtres occupées
  const overlaps = (L: number, s: number, e: number) => (busy[L] ?? []).some(([s2, e2]) => s < e2 - 0.01 && e > s2 + 0.01);
  const lanes = new Array<number>(captions.length).fill(0);
  for (const i of order) {
    const c = captions[i];
    let L = Math.max(0, Math.floor(c.lane ?? 0));
    while (overlaps(L, c.startSec, c.endSec)) L++;
    lanes[i] = L;
    (busy[L] ??= []).push([c.startSec, c.endSec]);
  }
  // Compacte les pistes vides (ex. tout le monde en piste 1 → redevient piste 0).
  const used = [...new Set(lanes)].sort((a, b) => a - b);
  const remap = new Map(used.map((l, n) => [l, n]));
  return { lanes: lanes.map((l) => remap.get(l)!), count: Math.max(1, used.length) };
}


/* ── Boîte d'un texte sur l'aperçu (fractions du cadre : centre + taille) ─────
   Le PNG a été rendu à (ex, ey, es) ; le texte a pu bouger / grandir depuis
   (le PNG frais n'est pas encore là) : on décale et on met à l'échelle le
   contour mesuré, exactement comme l'image affichée. Sans PNG : estimation. */
export type StageBox = { cx: number; cy: number; w: number; h: number };
/** Largeur de zone (wrapWidth, px @1080) correspondant à la boîte VISIBLE d'un
    texte : point de départ du geste « poignée latérale ». La marge intérieure
    d'un fond est retirée (wrapWidth = largeur des lignes, pas du fond). */
export function wrapFromBox(c: EditCaption, boxW: number): number {
  const bg = c.background && c.background !== "none";
  const pad = bg ? (c.paddingX ?? c.padding ?? 0) : 0;
  return Math.max(60, Math.round(boxW * 1080 - 2 * pad));
}
export const clampWrap = (v: number) => Math.round(Math.min(1040, Math.max(60, v)));

export function captionBox(c: EditCaption, png: CapPng | undefined, aspectWH: number): StageBox {
  const x = capX(c) / 100, y = capY(c) / 100, size = capSize(c);
  if (png?.box) {
    const k = size / png.es;
    const ox = png.ex / 100, oy = png.ey / 100;
    const bcx = (png.box.l + png.box.r) / 2, bcy = (png.box.t + png.box.b) / 2;
    return {
      cx: ox + (bcx - ox) * k + (x - ox), cy: oy + (bcy - oy) * k + (y - oy),
      w: (png.box.r - png.box.l) * k, h: (png.box.b - png.box.t) * k,
    };
  }
  const H = 1080 / aspectWH; // hauteur de référence (largeur 1080)
  const chars = captionDisplayText(c).length || 4;
  const w = Math.min(0.92, (chars * size * 0.55) / 1080);
  const lines = Math.max(1, Math.ceil((chars * size * 0.55) / (1080 * 0.85)));
  return { cx: x, cy: y, w, h: Math.min(0.6, (lines * size * 1.3) / H) };
}
