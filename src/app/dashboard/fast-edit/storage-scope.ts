// Mémoire locale de Fast Edit (réglages + séries) RANGÉE PAR COMPTE.
// localStorage appartient au navigateur, pas au compte : sans ce suffixe, se
// connecter avec un autre compte dans le même navigateur affichait les séries
// et les vidéos du compte précédent (bug du 12/12).
let scope = "";

/** À appeler en tête de FastEditClient, avant toute lecture. */
export function setStorageScope(userId: string): void {
  if (scope === userId) return;
  scope = userId;
  // Anciennes clés sans compte : on ne sait pas à qui elles sont → on les jette.
  try {
    localStorage.removeItem("duup.fastEdit.v1");
    localStorage.removeItem("duup.fastEdit.batches.v1");
  } catch { /* stockage indisponible */ }
}

export const scopedKey = (key: string): string => `${key}:${scope}`;
