// Historique de l'admin (table admin_actions, migration 065). Best-effort : si
// la table n'existe pas encore, l'action a quand même lieu et on le note en log.
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type AdminActionRow = {
  id: string; admin_email: string | null; target_user_id: string | null;
  action: string; details: Record<string, unknown>; reason: string | null; created_at: string;
};

export async function logAdminAction(opts: {
  admin: { id: string; email?: string | null };
  targetUserId?: string | null;
  action: string;
  details?: Record<string, unknown>;
  reason?: string | null;
}): Promise<void> {
  const { error } = await createAdminClient().from("admin_actions").insert({
    admin_user_id: opts.admin.id,
    admin_email: opts.admin.email ?? null,
    target_user_id: opts.targetUserId ?? null,
    action: opts.action,
    details: opts.details ?? {},
    reason: opts.reason?.slice(0, 500) ?? null,
  });
  if (error) console.warn(`[admin] historique non écrit (${opts.action}) — migration 065 appliquée ? ${error.message}`);
  else console.log(`[admin] ${opts.admin.email} → ${opts.action}${opts.targetUserId ? ` sur ${opts.targetUserId}` : ""}`);
}

export async function adminHistory(opts: { targetUserId?: string; limit?: number } = {}): Promise<AdminActionRow[]> {
  let q = createAdminClient().from("admin_actions").select("id,admin_email,target_user_id,action,details,reason,created_at").order("created_at", { ascending: false }).limit(opts.limit ?? 30);
  if (opts.targetUserId) q = q.eq("target_user_id", opts.targetUserId);
  const { data, error } = await q;
  return error ? [] : ((data ?? []) as AdminActionRow[]);
}
