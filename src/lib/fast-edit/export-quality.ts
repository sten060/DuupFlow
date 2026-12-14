// Qualité choisie AU TÉLÉCHARGEMENT (Fast Edit, comme CapCut) : les montages
// sortent en 1080p ; à la demande, chaque vidéo est convertie UNE fois en 720p
// ou 4K, rangée à côté de l'original (<id>.q2160.mp4) et servie ensuite par
// les routes de téléchargement (?q=). Disparaît avec le projet (1 h).

export const QUALITIES = [720, 1080, 2160] as const;
export type Quality = (typeof QUALITIES)[number];

export function parseQuality(v: unknown): Quality {
  const n = Number(v);
  return n === 720 || n === 2160 ? n : 1080;
}

/** Nom du fichier converti, rangé dans le dossier des variantes. */
export function qualityStoredName(storedName: string, q: Quality): string {
  return q === 1080 ? storedName : storedName.replace(/\.mp4$/i, "") + `.q${q}.mp4`;
}
