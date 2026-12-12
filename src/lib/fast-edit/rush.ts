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
//   · effet MIROIR (image inversée gauche/droite) sur 1 version sur 2 :
//     V2, V4, V6… (Sten 12/12). Le texte du template, posé après, n'est
//     jamais inversé.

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

export const RUSH_DIRECTIONS = ["centre", "gauche", "droite", "haut", "bas"] as const;

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);
const signed = (lo: number, hi: number) => (Math.random() < 0.5 ? -1 : 1) * between(lo, hi);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** `index` = n° de la version (0 = V1) : miroir sur 1 version sur 2. */
export function randomRush(durationSec: number, index = 0): RushTweak {
  const dir = RUSH_DIRECTIONS[Math.floor(Math.random() * RUSH_DIRECTIONS.length)];
  const offsetX = dir === "gauche" ? -50 : dir === "droite" ? 50 : 0;
  const offsetY = dir === "haut" ? -50 : dir === "bas" ? 50 : 0;
  // Début et/ou fin : au moins un des deux, jamais plus de 10 % au total.
  const which = Math.floor(Math.random() * 3); // 0 début, 1 fin, 2 les deux
  const budget = Math.max(0, durationSec * 0.1);
  let trimStart = which !== 1 ? between(0.1, 0.4) : 0;
  let trimEnd = which !== 0 ? between(0.1, 0.4) : 0;
  const k = trimStart + trimEnd > budget ? budget / (trimStart + trimEnd) : 1;
  trimStart *= k; trimEnd *= k;
  return {
    scale: Math.round(between(1.07, 1.12) * 1000) / 1000,
    offsetX, offsetY,
    trimStart: r2(trimStart), trimEnd: r2(trimEnd),
    volume: r2(1 + signed(0.04, 0.1)),
    brightness: Math.round(signed(0.01, 0.04) * 1000) / 1000,
    mirror: index % 2 === 1,
  };
}
