// Appels vers les services extérieurs (Google, Deepgram, Groq, Apify…) :
// TOUJOURS une durée max, et quelques nouveaux essais sur les pannes passagères.
//
// Avant : plusieurs appels n'avaient AUCUNE durée max (un service qui ne
// répond plus figeait la tâche indéfiniment) et un simple « 503 surchargé » ou
// une coupure réseau d'une seconde faisait échouer toute l'opération.
//
// Réessaie sur : coupure réseau, délai dépassé, 408, 429, 500, 502, 503, 504.
// Ne réessaie JAMAIS une erreur « définitive » (400, 401, 403, 404…) : ça ne
// changerait rien et ça coûterait du temps. Respecte Retry-After (≤ 30 s).
//
// ⚠ Le corps de la requête doit pouvoir être renvoyé (string, Buffer,
// Uint8Array) — pas un flux, qui serait consommé au premier essai.

export type RetryInit = RequestInit & {
  /** Durée max d'UN essai (ms). */
  timeoutMs: number;
  /** Nombre total d'essais (défaut 3). */
  tries?: number;
  /** Pour les logs. */
  label?: string;
};

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);
const BACKOFF_MS = [1_500, 4_000, 10_000, 20_000];

export async function fetchRetry(url: string, init: RetryInit): Promise<Response> {
  const { timeoutMs, tries = 3, label = "http", ...rest } = init;
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
      if (!RETRYABLE.has(res.status) || attempt === tries) return res;
      const ra = Number(res.headers.get("retry-after"));
      const wait = Number.isFinite(ra) && ra > 0 ? Math.min(30_000, ra * 1000) : BACKOFF_MS[attempt - 1] ?? 20_000;
      console.warn(`[${label}] HTTP ${res.status} — nouvel essai ${attempt + 1}/${tries} dans ${Math.round(wait / 1000)} s`);
      await res.body?.cancel().catch(() => {});
      await new Promise((r) => setTimeout(r, wait));
    } catch (e) {
      lastErr = e;
      if (attempt === tries) break;
      const wait = BACKOFF_MS[attempt - 1] ?? 20_000;
      const why = (e as Error)?.name === "TimeoutError" ? `pas de réponse en ${Math.round(timeoutMs / 1000)} s` : (e as Error)?.message;
      console.warn(`[${label}] ${why} — nouvel essai ${attempt + 1}/${tries} dans ${Math.round(wait / 1000)} s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`${label} : échec réseau`);
}
