// src/lib/uniqueness/store.ts — lecture/écriture de la table copy_uniqueness.
// Toute erreur est AVALÉE (journalisée une fois) : un score manquant ne doit
// jamais casser une duplication ni une page.

import { levelOf } from "./thresholds";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MetaCheck } from "./engine";

export type PairAlert = { type: "pair"; with: string; score: number };

export type UniquenessRow = {
  scope: string;
  file_name: string;
  status: "pending" | "done" | "failed";
  score_global: number | null;
  score_image: number | null;
  score_audio: number | null;
  audio_applicable: boolean | null;
  metadata: MetaCheck | null;
  alerts: PairAlert[];
  compute_ms: number | null;
  updated_at?: string;
};

/** Forme publique (API, MCP, UI). */
export type UniquenessPublic = {
  status: "pending" | "done" | "failed";
  global: number | null;
  image: number | null;
  audio: number | null;
  audio_applicable: boolean | null;
  level: "green" | "orange" | "red" | null;
  metadata: MetaCheck | null;
  alerts: PairAlert[];
};

const TABLE = "copy_uniqueness";

/** La table existe-t-elle ? (migration 067 appliquée à la main). Vérifié une
 *  fois toutes les 10 min : tant qu'elle manque, AUCUN score n'est calculé —
 *  sinon chaque copie payait le décodage + le modèle d'IA pour rien. */
let _ready: { ok: boolean; at: number } | null = null;
export async function uniquenessTableReady(): Promise<boolean> {
  if (_ready && Date.now() - _ready.at < 600_000) return _ready.ok;
  let ok = false;
  try {
    const { error } = await createAdminClient().from(TABLE).select("file_name").limit(1);
    ok = !error;
  } catch { ok = false; }
  _ready = { ok, at: Date.now() };
  return ok;
}
let warned = false;
function warn(e: unknown) {
  if (warned) return;
  warned = true;
  console.warn("[uniqueness] table copy_uniqueness indisponible (migration 067 appliquée ?) :", e instanceof Error ? e.message : e);
}

export { levelOf };

/** Un score « en cours » depuis plus de 30 min ne viendra plus (file en mémoire
 *  perdue au redémarrage du serveur) → affiché « échec » : un client d'API
 *  qui attend la fin du calcul ne boucle jamais indéfiniment. */
const STALE_PENDING_MS = 30 * 60_000;
export function toPublic(r: UniquenessRow): UniquenessPublic {
  const stale = r.status === "pending" && r.updated_at != null && Date.now() - Date.parse(r.updated_at) > STALE_PENDING_MS;
  return {
    status: stale ? "failed" : r.status,
    global: r.score_global,
    image: r.score_image,
    audio: r.score_audio,
    audio_applicable: r.audio_applicable,
    level: r.status === "done" ? levelOf(r.score_global) : null,
    metadata: r.metadata,
    alerts: Array.isArray(r.alerts) ? r.alerts : [],
  };
}

export async function markPending(p: { scope: string; fileName: string; userId: string | null; batchId: string; mode: string }) {
  try {
    const { error } = await createAdminClient().from(TABLE).upsert({
      scope: p.scope, file_name: p.fileName, user_id: p.userId, batch_id: p.batchId, mode: p.mode,
      status: "pending", updated_at: new Date().toISOString(),
    });
    if (error) warn(error);
  } catch (e) { warn(e); }
}

export async function saveResult(scope: string, fileName: string, patch: Record<string, unknown>) {
  try {
    const { error } = await createAdminClient().from(TABLE)
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("scope", scope).eq("file_name", fileName);
    if (error) warn(error);
  } catch (e) { warn(e); }
}

export async function addPairAlert(scope: string, fileName: string, alert: PairAlert) {
  try {
    const db = createAdminClient();
    const { data } = await db.from(TABLE).select("alerts").eq("scope", scope).eq("file_name", fileName).maybeSingle();
    const list: PairAlert[] = Array.isArray(data?.alerts) ? data!.alerts : [];
    if (list.some((a) => a.with === alert.with)) return;
    await db.from(TABLE).update({ alerts: [...list, alert] }).eq("scope", scope).eq("file_name", fileName);
  } catch (e) { warn(e); }
}

export async function getScores(scope: string, fileNames: string[]): Promise<Record<string, UniquenessPublic>> {
  if (fileNames.length === 0) return {};
  try {
    // Par paquets de 100 noms : une liste de 500 dans l'URL dépasse la taille
    // acceptée par l'API (la requête échouait en silence).
    const names = fileNames.slice(0, 500);
    const out: Record<string, UniquenessPublic> = {};
    for (let i = 0; i < names.length; i += 100) {
      const { data, error } = await createAdminClient().from(TABLE)
        .select("scope,file_name,status,score_global,score_image,score_audio,audio_applicable,metadata,alerts,compute_ms,updated_at")
        .eq("scope", scope).in("file_name", names.slice(i, i + 100));
      if (error) { warn(error); return out; }
      for (const r of (data ?? []) as UniquenessRow[]) out[r.file_name] = toPublic(r);
    }
    return out;
  } catch (e) { warn(e); return {}; }
}
