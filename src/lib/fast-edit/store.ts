// Fast Edit — templates perso et publics (table fast_edit_templates, mig. 068).
// Serveur uniquement. Tolère la migration non appliquée : on renvoie
// `unavailable` au lieu de planter (les templates DuupFlow restent utilisables).

import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeDoc, type TemplateDoc } from "./template-doc";

export type StoredTemplate = {
  id: string; name: string; overlay: TemplateDoc;
  isPublic: boolean; useCount: number; mine: boolean; createdAt: string;
};
export type PublicSort = "most" | "least" | "recent";

export const MAX_PERSO_TEMPLATES = 50;
const COLS = "id, owner_id, name, overlay, is_public, use_count, created_at";

const missingTable = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "PGRST205" || e.code === "42P01" || /fast_edit_templates/.test(e.message ?? ""));

type Row = { id: string; owner_id: string; name: string; overlay: unknown; is_public: boolean; use_count: number; created_at: string };
const toPublic = (r: Row, userId: string): StoredTemplate | null => {
  const overlay = normalizeDoc(r.overlay); // ancien format (v1) ou ligne abîmée → ignorée
  return overlay ? {
    id: r.id, name: r.name, overlay, isPublic: r.is_public,
    useCount: r.use_count, mine: r.owner_id === userId, createdAt: r.created_at,
  } : null;
};
const rows = (data: Row[], userId: string) => data.map((r) => toPublic(r, userId)).filter((x): x is StoredTemplate => !!x);

export function cleanName(v: unknown): string | null {
  const s = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  return s.length ? s : null;
}
/** Un template valide (format v2, au moins un élément ou un hook). */
export function cleanOverlay(v: unknown): TemplateDoc | null {
  return normalizeDoc(v);
}

/** Un template utilisable par ce user : le sien, ou un template public. */
export async function getUsableTemplate(userId: string, id: string): Promise<StoredTemplate | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await createAdminClient().from("fast_edit_templates").select(COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const r = data as Row;
  if (r.owner_id !== userId && !r.is_public) return null;
  return toPublic(r, userId);
}

export async function listMine(userId: string) {
  const { data, error } = await createAdminClient().from("fast_edit_templates").select(COLS)
    .eq("owner_id", userId).order("created_at", { ascending: false }).limit(MAX_PERSO_TEMPLATES);
  if (error) return { items: [] as StoredTemplate[], unavailable: missingTable(error) };
  return { items: rows(data as Row[], userId), unavailable: false };
}

/** Templates rendus publics par D'AUTRES users depuis `since` (notification de
 *  la cloche). Les plus récents d'abord, 10 max : c'est une alerte, pas une liste. */
export async function listNewPublic(userId: string, since: string) {
  const { data, error } = await createAdminClient().from("fast_edit_templates")
    .select("id, name, published_at").eq("is_public", true).neq("owner_id", userId)
    .gt("published_at", since).order("published_at", { ascending: false }).limit(10);
  if (error) return { items: [] as { id: string; name: string; publishedAt: string }[] };
  return { items: (data as { id: string; name: string; published_at: string }[]).map((r) => ({ id: r.id, name: r.name, publishedAt: r.published_at })) };
}

export async function listPublic(userId: string, sort: PublicSort, q: string) {
  let query = createAdminClient().from("fast_edit_templates").select(COLS).eq("is_public", true);
  if (q) query = query.ilike("name", `%${q.replace(/[%_\\]/g, "")}%`);
  query = sort === "recent"
    ? query.order("published_at", { ascending: false, nullsFirst: false })
    : query.order("use_count", { ascending: sort === "least" }).order("created_at", { ascending: false });
  const { data, error } = await query.limit(60);
  if (error) return { items: [] as StoredTemplate[], unavailable: missingTable(error) };
  return { items: rows(data as Row[], userId), unavailable: false };
}

export async function createTemplate(userId: string, name: string, overlay: TemplateDoc) {
  const db = createAdminClient();
  const { count, error: cErr } = await db.from("fast_edit_templates").select("id", { count: "exact", head: true }).eq("owner_id", userId);
  // Un comptage « head » en échec renvoie une erreur sans détail : c'est
  // l'insertion qui dira si la table manque.
  if (!cErr && (count ?? 0) >= MAX_PERSO_TEMPLATES) return { error: "limit" } as const;
  const { data, error } = await db.from("fast_edit_templates").insert({ owner_id: userId, name, overlay }).select(COLS).single();
  if (error) return { error: missingTable(error) ? "unavailable" : "db" } as const;
  const item = toPublic(data as Row, userId);
  return item ? ({ item } as const) : ({ error: "db" } as const);
}

export async function updateTemplate(userId: string, id: string, patch: { name?: string; overlay?: TemplateDoc; isPublic?: boolean }) {
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.name) row.name = patch.name;
  if (patch.overlay) row.overlay = patch.overlay;
  if (typeof patch.isPublic === "boolean") { row.is_public = patch.isPublic; if (patch.isPublic) row.published_at = new Date().toISOString(); }
  const { data, error } = await createAdminClient().from("fast_edit_templates").update(row)
    .eq("id", id).eq("owner_id", userId).select(COLS).maybeSingle();
  if (error) return { error: missingTable(error) ? "unavailable" : "db" } as const;
  if (!data) return { error: "notfound" } as const;
  const item = toPublic(data as Row, userId);
  return item ? ({ item } as const) : ({ error: "db" } as const);
}

export async function deleteTemplate(userId: string, id: string) {
  const { error } = await createAdminClient().from("fast_edit_templates").delete().eq("id", id).eq("owner_id", userId);
  return !error;
}

/** +n usages par template (montages LIVRÉS). Ids DuupFlow ignorés. */
export async function recordUses(uses: Record<string, number>) {
  const clean: Record<string, number> = {};
  for (const [k, v] of Object.entries(uses)) {
    if (/^[0-9a-f-]{36}$/i.test(k) && Number.isFinite(v) && v > 0) clean[k] = Math.min(1000, Math.round(v));
  }
  if (!Object.keys(clean).length) return;
  const { error } = await createAdminClient().rpc("fast_edit_templates_used", { uses: clean });
  if (error) console.error("[fast-edit] usages non comptés :", error.message);
}
