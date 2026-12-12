// Seuils du score d'unicité (estimation) — UNE seule source pour le serveur,
// l'UI, l'API et le MCP. Calibrés le 11/12/2026 (voir README.md) :
// ≥ 60 vert · 40–59 orange · < 40 rouge.
export const THRESHOLDS = { green: 60, orange: 40 } as const;

export type UniqLevel = "green" | "orange" | "red";

export function levelOf(score: number | null | undefined): UniqLevel | null {
  if (score === null || score === undefined) return null;
  return score >= THRESHOLDS.green ? "green" : score >= THRESHOLDS.orange ? "orange" : "red";
}
