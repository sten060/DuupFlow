// Webhooks de fin de job de l'API publique (/api/v1).
//
// Le client passe `webhook_url` (https) en créant un job vidéo. Quand le job
// se termine (completed ou failed), on POST un JSON signé vers cette URL :
//
//   POST <webhook_url>
//   Content-Type: application/json
//   DuupFlow-Event: job.completed | job.failed
//   DuupFlow-Signature: t=<unix>,v1=<hex HMAC-SHA256(secret, "<t>.<body>")>
//   { id, type, status, result: { files: [{ name, bytes, url }] } | null, error, created_at }
//
// Le secret de signature est propre à chaque compte (whsec_…), lisible via
// GET /api/v1/me. Il est DÉRIVÉ (HMAC d'un secret serveur + user id) : rien à
// stocker, rien à migrer. Changer API_WEBHOOK_SECRET change tous les secrets.
//
// Livraison : 3 tentatives (immédiat, +10 s, +60 s), 10 s de délai max chacune,
// succès = réponse 2xx. Best-effort : le polling GET /jobs/:id reste la
// référence. Le résultat de la livraison est noté dans params.webhook.

import crypto from "crypto";
import net from "net";
import { createAdminClient } from "@/lib/supabase/admin";

const RETRY_DELAYS_MS = [0, 10_000, 60_000];
const TIMEOUT_MS = 10_000;

function serverSecret(): string {
  return process.env.API_WEBHOOK_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "duupflow-dev-webhook-secret";
}

/** Secret de signature du compte (affiché par GET /api/v1/me). */
export function webhookSecretFor(userId: string): string {
  return "whsec_" + crypto.createHmac("sha256", serverSecret()).update(`webhook:${userId}`).digest("hex");
}

/** Signe un corps de requête (format documenté dans /docs/api). */
export function signWebhook(secret: string, timestamp: number, body: string): string {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

/** Hôte interne / privé : refusé (anti-SSRF de base). */
function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal")) return true;
  if (net.isIP(h) === 4) {
    const [a, b] = h.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  if (net.isIP(h) === 6) return h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80") || h === "::";
  return false;
}

/** Valide le champ `webhook_url` (optionnel). */
export function parseWebhookUrl(raw: unknown): { url: string | null } | { error: string } {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return { url: null };
  let u: URL;
  try { u = new URL(s); } catch { return { error: "'webhook_url' must be a valid URL." }; }
  if (u.protocol !== "https:") return { error: "'webhook_url' must use https." };
  if (isPrivateHost(u.hostname)) return { error: "'webhook_url' must point to a public host." };
  if (s.length > 2000) return { error: "'webhook_url' is too long (max 2000 characters)." };
  return { url: u.toString() };
}

type JobRow = {
  id: string; user_id: string; type: string; status: string;
  params: Record<string, unknown>; result: unknown; error: string | null; created_at: string;
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Envoie le webhook d'un job terminé, si le client en a demandé un. Ne lève jamais. */
export async function fireJobWebhook(jobId: string): Promise<void> {
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("api_jobs")
      .select("id, user_id, type, status, params, result, error, created_at")
      .eq("id", jobId)
      .maybeSingle();
    const job = data as JobRow | null;
    if (!job) return;
    const url = typeof job.params?.webhook_url === "string" ? job.params.webhook_url : null;
    if (!url || (job.status !== "completed" && job.status !== "failed")) return;
    if ((job.params?.webhook as { delivered_at?: string } | undefined)?.delivered_at) return; // déjà livré

    const origin = typeof job.params?.origin === "string" ? job.params.origin : "https://www.duupflow.com";
    const files = job.status === "completed"
      ? ((job.result as { files?: { name: string; bytes: number }[] } | null)?.files ?? []).map((f) => ({
          name: f.name,
          bytes: f.bytes,
          url: `${origin}/api/v1/jobs/${job.id}/files/${encodeURIComponent(f.name)}`,
        }))
      : null;
    const body = JSON.stringify({
      id: job.id,
      type: job.type,
      status: job.status,
      result: files ? { files } : null,
      error: job.status === "failed" ? job.error : null,
      created_at: job.created_at,
    });
    const secret = webhookSecretFor(job.user_id);

    let lastError = "";
    for (let i = 0; i < RETRY_DELAYS_MS.length; i++) {
      if (RETRY_DELAYS_MS[i]) await sleep(RETRY_DELAYS_MS[i]);
      const t = Math.floor(Date.now() / 1000);
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "DuupFlow-Webhooks/1",
            "DuupFlow-Event": `job.${job.status}`,
            "DuupFlow-Signature": `t=${t},v1=${signWebhook(secret, t, body)}`,
          },
          body,
          redirect: "manual",
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: "no-store",
        });
        if (res.ok) {
          await admin.from("api_jobs").update({
            params: { ...job.params, webhook: { delivered_at: new Date().toISOString(), attempts: i + 1 } },
          }).eq("id", job.id);
          return;
        }
        lastError = `HTTP ${res.status}`;
      } catch (e) {
        lastError = (e as Error)?.message || "network error";
      }
    }
    await admin.from("api_jobs").update({
      params: { ...job.params, webhook: { failed_at: new Date().toISOString(), attempts: RETRY_DELAYS_MS.length, last_error: lastError.slice(0, 200) } },
    }).eq("id", job.id);
  } catch (e) {
    console.error(`[api-webhooks] job ${jobId}:`, (e as Error)?.message);
  }
}
