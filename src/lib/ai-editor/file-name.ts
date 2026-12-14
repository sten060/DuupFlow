// src/lib/ai-editor/file-name.ts
//
// Label affiché d'une variante → nom de FICHIER de téléchargement.
// LA règle unique, partagée par le téléchargement unitaire, l'archive zip et
// l'envoi Drive : le fichier doit porter LE MÊME nom que la carte de la galerie
// (accents et espaces conservés), sinon le user ne s'y retrouve plus.
// Aucune dépendance : importable côté serveur comme côté client.

/** Tirets/apostrophes typographiques normalisés, caractères interdits d'un nom
 *  de fichier retirés, espaces effondrés. Renvoie "" si rien d'affichable. */
export function cleanFileName(label: string): string {
  return label
    .replace(/[—–]/g, "-")
    .replace(/[’]/g, "'")
    .replace(/[^\w\-.' À-ÿ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nom NEUTRE d'une vidéo Fast Edit, façon fichier de téléphone :
 *  « IMG_20261214_4F9A1C2E.mp4 » — comme la duplication (jamais le nom du
 *  produit, du template ni de la vidéo d'origine : la plateforme lit ce nom à
 *  l'upload, et un même nom de template sur 50 comptes est une signature).
 *  Aléatoire en apparence mais STABLE pour une même vidéo (dérivé de son id) :
 *  la télécharger deux fois donne le même nom, deux vidéos jamais le même. */
export function neutralVideoName(id: string, createdAt: number): string {
  // FNV-1a 32 bits ×2 (graines différentes) → 8 caractères hexadécimaux sûrs.
  const fnv = (s: string, seed: number) => {
    let h = seed >>> 0;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h;
  };
  const tag = (fnv(id, 2166136261) ^ fnv(id.split("").reverse().join(""), 33554467)) >>> 0;
  const d = new Date(Number.isFinite(createdAt) && createdAt > 0 ? createdAt : Date.now());
  const ymd = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
  return `IMG_${ymd}_${tag.toString(16).toUpperCase().padStart(8, "0")}.mp4`;
}
