// Éditeur — MODÈLE de la timeline partagée (fonctions PURES, testables).
//
// La timeline ne connaît pas les données métier (plan de l'Éditeur IA, template
// Fast Edit) : chaque éditeur lui donne des RANGÉES de BLOCS génériques, et
// reçoit en retour des ACTIONS (déplacer, rogner, réordonner…) qu'il traduit
// dans son propre modèle. Règles reprises du guide « éditeur manuel » :
//   · temps arrondi à la FRAME (30 i/s) ;
//   · aimant : 0, tête de lecture et bords des autres blocs, seuil en PIXELS
//     écran (même force quel que soit le zoom) ;
//   · règle : pas d'étiquette choisi pour garder ≥ 70 px entre deux étiquettes.

export const FPS = 30;
export const SNAP_PX = 7;   // force de l'aimant (px écran)
export const EDGE_PX = 6;   // largeur de prise d'un bord de bloc
export const MIN_CLIP_PX = 3; // un bloc n'est jamais plus fin (reste cliquable)
export const ZOOM_MAX = 64;
export const MIN_LEN = 1 / FPS; // durée mini d'un bloc rogné : UNE image (comme CapCut)

/** Arrondi à la frame. */
export const toFrame = (s: number) => Math.round(s * FPS) / FPS;

export type ClipTone = "main" | "media" | "text" | "variable" | "subs" | "audio" | "hook";

export type Clip = {
  id: string;
  start: number;            // s, timeline
  end: number;              // s, timeline (exclusif)
  label: string;
  tone: ClipTone;
  /** "free" = glisser dans le temps ; "reorder" = piste séquentielle (plans) :
   *  glisser change l'ORDRE ; false = immobile. */
  move: "free" | "reorder" | false;
  trimStart?: boolean;
  trimEnd?: boolean;
  /** Limites de rognage (s timeline) : la source n'a pas plus de matière. */
  minStart?: number;
  maxEnd?: number;
  thumb?: string | null;
  /** Badges affichés dans le bloc (transition, effets…). */
  badges?: string[];
  /** Exclu du rectangle de sélection et de ⌘A (ex. sous-titres sur toute la vidéo). */
  noMarquee?: boolean;
  title?: string;
};

export type Row = {
  id: string;
  kind: "main" | "lane" | "audio" | "static";
  height?: number;
  clips: Clip[];
  /** Un bloc de cette rangée peut être glissé vers une autre rangée « lane ». */
  laneIndex?: number;
};

export type TimelineAction =
  | { kind: "move"; ids: string[]; delta: number; toLane?: number | "new" }
  | { kind: "reorder"; id: string; toIndex: number }
  | { kind: "trim"; id: string; edge: "start" | "end"; value: number };

/** Points d'accroche : 0, fin, tête de lecture, bords des autres blocs. */
export function snapTargets(rows: Row[], playhead: number, total: number, except: readonly string[] = []): number[] {
  const set = new Set<number>([0, toFrame(playhead), toFrame(total)]);
  for (const r of rows) for (const c of r.clips) {
    if (except.includes(c.id)) continue;
    set.add(toFrame(c.start)); set.add(toFrame(c.end));
  }
  return [...set].sort((a, b) => a - b);
}

/** La cible la plus proche dans `threshold` (s), sinon la valeur elle-même. */
export function snap(value: number, targets: readonly number[], threshold: number): { value: number; snapped: number | null } {
  let best: number | null = null;
  for (const t of targets) {
    if (Math.abs(t - value) <= threshold && (best === null || Math.abs(t - value) < Math.abs(best - value))) best = t;
  }
  return { value: best ?? value, snapped: best };
}

/** Pas de la règle (s) : le premier qui laisse ≥ 70 px entre deux étiquettes. */
const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
export function rulerStep(pxPerSec: number): number {
  return STEPS.find((s) => s * pxPerSec >= 70) ?? 1200;
}

export function fmtRuler(s: number): string {
  const m = Math.floor(s / 60), r = s - m * 60;
  return `${m}:${String(Math.floor(r)).padStart(2, "0")}${r % 1 ? ".5" : ""}`;
}
export function fmtDelta(s: number): string {
  return `${s >= 0 ? "+" : "−"}${Math.abs(s).toFixed(1)}s`;
}

/** Facteur de zoom d'un événement molette : doux au trackpad, ±25 % max par cran. */
export function wheelZoomFactor(e: { deltaY: number; deltaMode: number }): number {
  const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
  return Math.exp(-Math.max(-22, Math.min(22, px)) * 0.01);
}

/** Calcul d'un glisser de bloc (état LOCAL pendant le geste — rien n'est
 *  appliqué avant le relâchement). */
export function dragResult(o: {
  mode: "move" | "start" | "end";
  start: number; end: number;
  df: number;                 // décalage brut (s)
  targets: readonly number[];
  threshold: number;          // s
  groupMinStart: number;      // plus petit début du groupe déplacé (ne passe pas avant 0)
  total: number;
  minStart?: number; maxEnd?: number;
}): { start: number; end: number; snapped: number | null } {
  const { mode, start, end, df, targets, threshold } = o;
  const len = end - start;
  if (mode === "move") {
    const a = snap(start + df, targets, threshold);
    const b = snap(end + df, targets, threshold);
    const useEnd = b.snapped !== null && (a.snapped === null || Math.abs(b.value - (end + df)) < Math.abs(a.value - (start + df)));
    let delta = (useEnd ? b.value - len : a.value) - start;
    delta = Math.max(delta, -o.groupMinStart);
    const s = toFrame(start + delta);
    return { start: s, end: toFrame(s + len), snapped: useEnd ? b.snapped : a.snapped };
  }
  if (mode === "start") {
    const a = snap(start + df, targets, threshold);
    const s = toFrame(Math.max(o.minStart ?? 0, Math.min(a.value, end - MIN_LEN)));
    return { start: s, end, snapped: a.snapped };
  }
  const b = snap(end + df, targets, threshold);
  const e = toFrame(Math.min(o.maxEnd ?? Number.POSITIVE_INFINITY, Math.max(start + MIN_LEN, b.value)));
  return { start, end: e, snapped: b.snapped };
}

/** Piste séquentielle : à quel index tombe un bloc glissé (par son centre) ? */
export function reorderIndex(clips: readonly Clip[], id: string, newStart: number): number {
  const me = clips.find((c) => c.id === id);
  if (!me) return 0;
  const center = newStart + (me.end - me.start) / 2;
  const others = clips.filter((c) => c.id !== id);
  let idx = 0;
  for (const c of others) if (center > (c.start + c.end) / 2) idx++;
  return idx;
}
