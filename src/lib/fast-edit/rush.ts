// src/lib/fast-edit/rush.ts
//
// « Varier aussi la vidéo » (Sten 12/12) : AVANT de poser le template, le
// rush de chaque variante est retouché au hasard, légèrement. Aucune IA :
// du tirage au hasard dans des bornes fixes.
//   · zoom de 7 à 12 % (Sten 12/12), puis recadrage : centre, gauche, droite, haut ou
//     bas (le cadre glisse jusqu'au bord de la marge créée par le zoom) ;
//   · début et/ou fin coupés (0,1 à 0,4 s chacun, jamais plus de 10 % de la vidéo) ;
//   · volume ± 4 à 10 % ;
//   · luminosité ± 1 à 4 % ;
//   · effet MIROIR (image inversée gauche/droite) sur 1 montage sur 2 d'une
//     même vidéo, tous templates et variantes confondus (Sten 12/12, 14/12).
//     Le texte du template, posé après, n'est jamais inversé.

export type RushTweak = {
  scale: number;
  offsetX: number;   // -50..50 (% de la marge du zoom)
  offsetY: number;
  trimStart: number; // s
  trimEnd: number;   // s
  volume: number;    // 1 = inchangé
  brightness: number; // 0 = inchangé (-1..1)
  mirror: boolean;
};

/** Réglages du user (fenêtre ⚙️) : chaque effet s'active / se désactive et
 *  ses bornes se règlent DANS des limites fixes (sanitizeRushOptions). */
export type RushOptions = {
  zoom: boolean; zoomMin: number; zoomMax: number; // % (1–25)
  mirror: boolean;
  cut: boolean; cutMax: number;   // s (0,1–1,5) par bout coupé
  sound: boolean; soundMax: number; // % (1–30)
  light: boolean; lightMax: number; // % (1–15)
};
export const RUSH_DEFAULTS: RushOptions = {
  zoom: true, zoomMin: 7, zoomMax: 12, mirror: true, cut: true, cutMax: 0.4, sound: true, soundMax: 10, light: true, lightMax: 4,
};
export const RUSH_LIMITS = { zoom: [1, 25], cutMax: [0.1, 1.5], soundMax: [1, 30], lightMax: [1, 15] } as const;

const clampN = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
/** Réglages reçus du navigateur → bornés (rien hors limites ne passe). */
export function sanitizeRushOptions(raw: unknown): RushOptions {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const b = (k: keyof RushOptions) => (typeof o[k] === "boolean" ? (o[k] as boolean) : (RUSH_DEFAULTS[k] as boolean));
  const [zl, zh] = RUSH_LIMITS.zoom;
  let zoomMin = clampN(o.zoomMin, zl, zh, RUSH_DEFAULTS.zoomMin), zoomMax = clampN(o.zoomMax, zl, zh, RUSH_DEFAULTS.zoomMax);
  if (zoomMin > zoomMax) [zoomMin, zoomMax] = [zoomMax, zoomMin];
  return {
    zoom: b("zoom"), zoomMin, zoomMax, mirror: b("mirror"),
    cut: b("cut"), cutMax: clampN(o.cutMax, RUSH_LIMITS.cutMax[0], RUSH_LIMITS.cutMax[1], RUSH_DEFAULTS.cutMax),
    sound: b("sound"), soundMax: clampN(o.soundMax, RUSH_LIMITS.soundMax[0], RUSH_LIMITS.soundMax[1], RUSH_DEFAULTS.soundMax),
    light: b("light"), lightMax: clampN(o.lightMax, RUSH_LIMITS.lightMax[0], RUSH_LIMITS.lightMax[1], RUSH_DEFAULTS.lightMax),
  };
}

export const RUSH_DIRECTIONS = ["centre", "gauche", "droite", "haut", "bas"] as const;

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const signed = (lo: number, hi: number) => (Math.random() < 0.5 ? -1 : 1) * between(lo, hi);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** `index` = n° du montage pour CETTE vidéo (0 = 1er, templates × variantes
 *  confondus) : miroir sur 1 sur 2 (2e, 4e, 6e…). */
export function randomRush(durationSec: number, index = 0, opts: RushOptions = RUSH_DEFAULTS): RushTweak {
  const dir = RUSH_DIRECTIONS[Math.floor(Math.random() * RUSH_DIRECTIONS.length)];
  const zoom = opts.zoom && opts.zoomMax > 0;
  const offsetX = !zoom ? 0 : dir === "gauche" ? -50 : dir === "droite" ? 50 : 0;
  const offsetY = !zoom ? 0 : dir === "haut" ? -50 : dir === "bas" ? 50 : 0;
  // Début et/ou fin : au moins un des deux, jamais plus de 10 % au total.
  let trimStart = 0, trimEnd = 0;
  if (opts.cut) {
    const which = Math.floor(Math.random() * 3); // 0 début, 1 fin, 2 les deux
    const lo = Math.min(0.1, opts.cutMax);
    trimStart = which !== 1 ? between(lo, opts.cutMax) : 0;
    trimEnd = which !== 0 ? between(lo, opts.cutMax) : 0;
    const budget = Math.max(0, durationSec * 0.1);
    const k = trimStart + trimEnd > budget ? budget / (trimStart + trimEnd) : 1;
    trimStart *= k; trimEnd *= k;
  }
  return {
    scale: zoom ? Math.round(between(1 + opts.zoomMin / 100, 1 + opts.zoomMax / 100) * 1000) / 1000 : 1,
    offsetX, offsetY,
    trimStart: r2(trimStart), trimEnd: r2(trimEnd),
    volume: opts.sound ? r2(1 + signed(opts.soundMax * 0.4 / 100, opts.soundMax / 100)) : 1,
    brightness: opts.light ? Math.round(signed(opts.lightMax * 0.25 / 100, opts.lightMax / 100) * 1000) / 1000 : 0,
    mirror: opts.mirror && index % 2 === 1,
  };
}
