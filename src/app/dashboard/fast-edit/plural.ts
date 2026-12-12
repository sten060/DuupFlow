// Fast Edit — pluriels propres (« 1 vidéo », « 3 vidéos ») au lieu de
// « vidéo(s) ». Chaque libellé a deux clés i18n : <clé>_one et <clé>_other.
type T = (key: string, vars?: Record<string, string | number>) => string;

export const plural = (t: T, key: string, n: number, vars: Record<string, string | number> = {}) =>
  t(`${key}_${n === 1 ? "one" : "other"}`, { n, ...vars });
