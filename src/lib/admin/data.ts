// Données de l'espace admin — lecture seule, via la clé service (contourne RLS).
// Chaque bloc est protégé : une table/colonne manquante (migration pas encore
// appliquée) vide le bloc concerné au lieu de casser toute la page.

import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPaidPlan } from "@/lib/plans";

export type AuthInfo = { email: string | null; lastSignIn: string | null; createdAt: string | null; provider: string | null };

export type ProfileRow = {
  id: string;
  first_name: string | null;
  agency_name: string | null;
  plan: string | null;
  has_paid: boolean | null;
  is_guest: boolean | null;
  host_user_id: string | null;
  created_at: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  subscription_status: string | null;
  cancel_at_period_end: boolean | null;
  payment_overdue: boolean | null;
  payment_overdue_since: string | null;
  paused_plan: string | null;
  trial_end: string | null;
  ai_balance_cents: number | null;
  subscribed_at: string | null;
  subscription_period_start: string | null;
  onboarding_source: string | null;
  pending_plan: string | null;
};

const PROFILE_COLS =
  "id,first_name,agency_name,plan,has_paid,is_guest,host_user_id,created_at,stripe_customer_id,stripe_subscription_id,subscription_status,cancel_at_period_end,payment_overdue,payment_overdue_since,paused_plan,trial_end,ai_balance_cents,subscribed_at,subscription_period_start,onboarding_source,pending_plan";

// ── Emails (ils vivent dans auth.users, pas dans profiles) ─────────────────
// Mis en cache 60 s : la liste complète est relue au plus 1×/min.
type AuthCache = { at: number; map: Map<string, AuthInfo> };
const G = globalThis as { __duupAdminAuth?: AuthCache };

export async function authUsers(): Promise<Map<string, AuthInfo>> {
  if (G.__duupAdminAuth && Date.now() - G.__duupAdminAuth.at < 60_000) return G.__duupAdminAuth.map;
  const db = createAdminClient();
  const map = new Map<string, AuthInfo>();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error || !data?.users?.length) break;
    for (const u of data.users) {
      map.set(u.id, {
        email: u.email ?? null,
        lastSignIn: u.last_sign_in_at ?? null,
        createdAt: u.created_at ?? null,
        provider: (u.app_metadata as { provider?: string } | undefined)?.provider ?? null,
      });
    }
    if (data.users.length < 1000) break;
  }
  G.__duupAdminAuth = { at: Date.now(), map };
  return map;
}

/** Lit TOUTES les lignes (Supabase plafonne à 1000 par requête). */
async function fetchAll<T>(make: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < 100_000; from += 1000) {
    const { data, error } = await make(from, from + 999);
    if (error || !data) break;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export async function allProfiles(): Promise<ProfileRow[]> {
  const db = createAdminClient();
  return fetchAll<ProfileRow>((a, b) => db.from("profiles").select(PROFILE_COLS).order("created_at", { ascending: false }).range(a, b) as never);
}

/** Abonnement Stripe réellement en cours (pas juste « plan » écrit en base). */
export function isLivePaying(p: ProfileRow): boolean {
  return !p.is_guest && isPaidPlan(p.plan) && !!p.stripe_subscription_id &&
    (p.subscription_status === "active" || p.subscription_status === "trialing" || p.subscription_status === "past_due");
}

/** Vrai impayé : un RENOUVELLEMENT refusé (abonnement en retard, accès
 *  suspendu). Le drapeau payment_overdue reste aussi posé sur des premiers
 *  paiements jamais aboutis (statut incomplete_expired) : ce n'en sont pas. */
export function isOverdue(p: ProfileRow): boolean {
  return !!p.payment_overdue && (p.subscription_status === "past_due" || p.subscription_status === "unpaid");
}

/** Plan payant SANS abonnement Stripe actif — offert à la main, ou anomalie. */
export function isPaidWithoutStripe(p: ProfileRow): boolean {
  return !p.is_guest && isPaidPlan(p.plan) && !(p.stripe_subscription_id && (p.subscription_status === "active" || p.subscription_status === "trialing" || p.subscription_status === "past_due"));
}

export type JobRow = {
  id: string; user_id: string | null; kind: string; label: string | null; status: string;
  quota_type: string | null; reserved: number; delivered: number; refunded: number;
  created_at: string; finished_at: string | null; error?: string | null;
};

async function selectJobs(q: (cols: string) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>): Promise<JobRow[]> {
  const base = "id,user_id,kind,label,status,quota_type,reserved,delivered,refunded,created_at,finished_at";
  let r = await q(base + ",error");
  if (r.error) r = await q(base); // migration 064 pas encore appliquée
  return (r.data ?? []) as JobRow[];
}

export async function recentJobs(opts: { userId?: string; sinceHours?: number; statuses?: string[]; limit?: number }): Promise<JobRow[]> {
  const db = createAdminClient();
  return selectJobs((cols) => {
    let q = db.from("server_jobs").select(cols).order("created_at", { ascending: false }).limit(opts.limit ?? 50);
    if (opts.userId) q = q.eq("user_id", opts.userId);
    if (opts.sinceHours) q = q.gte("created_at", new Date(Date.now() - opts.sinceHours * 3600_000).toISOString());
    if (opts.statuses) q = q.in("status", opts.statuses);
    return q as never;
  });
}

export type ApiJobRow = { id: string; user_id: string; type: string; status: string; error: string | null; message: string | null; created_at: string; updated_at: string };

export async function recentApiJobs(opts: { userId?: string; sinceHours?: number; failedOnly?: boolean; limit?: number }): Promise<ApiJobRow[]> {
  const db = createAdminClient();
  let q = db.from("api_jobs").select("id,user_id,type,status,error,message,created_at,updated_at").order("created_at", { ascending: false }).limit(opts.limit ?? 20);
  if (opts.userId) q = q.eq("user_id", opts.userId);
  if (opts.sinceHours) q = q.gte("created_at", new Date(Date.now() - opts.sinceHours * 3600_000).toISOString());
  if (opts.failedOnly) q = q.eq("status", "failed");
  const { data } = await q;
  return (data ?? []) as ApiJobRow[];
}

export type MessageRow = { id: string; user_id: string | null; user_email: string | null; created_at: string; kind: "support" | "idea" | "cancel"; title: string | null; body: string; extra?: string | null };

export async function recentMessages(opts: { userId?: string; limit?: number } = {}): Promise<MessageRow[]> {
  const db = createAdminClient();
  const lim = opts.limit ?? 30;
  const byUser = <T extends { eq: (c: string, v: string) => T }>(q: T) => (opts.userId ? q.eq("user_id", opts.userId) : q);
  const [s, f, c] = await Promise.all([
    byUser(db.from("support_messages").select("id,user_id,user_email,contact,subject,message,created_at").order("created_at", { ascending: false }).limit(lim) as never) as unknown as Promise<{ data: Record<string, string>[] | null }>,
    byUser(db.from("feature_requests").select("id,user_id,user_email,plan,message,page,created_at").order("created_at", { ascending: false }).limit(lim) as never) as unknown as Promise<{ data: Record<string, string>[] | null }>,
    byUser(db.from("cancellation_feedback").select("id,user_id,user_email,feedback,created_at").order("created_at", { ascending: false }).limit(lim) as never) as unknown as Promise<{ data: Record<string, string>[] | null }>,
  ]);
  const out: MessageRow[] = [
    ...(s.data ?? []).map((r) => ({ id: r.id, user_id: r.user_id, user_email: r.user_email, created_at: r.created_at, kind: "support" as const, title: r.subject, body: r.message, extra: r.contact })),
    ...(f.data ?? []).map((r) => ({ id: r.id, user_id: r.user_id, user_email: r.user_email, created_at: r.created_at, kind: "idea" as const, title: r.page ? `Depuis ${r.page}` : null, body: r.message, extra: r.plan })),
    ...(c.data ?? []).map((r) => ({ id: r.id, user_id: r.user_id, user_email: r.user_email, created_at: r.created_at, kind: "cancel" as const, title: null, body: r.feedback })),
  ];
  return out.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, lim);
}

/** Tâches des dernières 24 h, par type et issue (page Santé). */
export async function jobsBreakdown(hours = 24): Promise<{ kind: string; total: number; done: number; failed: number; interrupted: number; stopped: number; running: number }[]> {
  const db = createAdminClient();
  const rows = await fetchAll<{ kind: string; status: string }>((a, b) =>
    db.from("server_jobs").select("kind,status").gte("created_at", new Date(Date.now() - hours * 3600_000).toISOString()).range(a, b) as never);
  const m = new Map<string, { kind: string; total: number; done: number; failed: number; interrupted: number; stopped: number; running: number }>();
  for (const r of rows) {
    const e = m.get(r.kind) ?? { kind: r.kind, total: 0, done: 0, failed: 0, interrupted: 0, stopped: 0, running: 0 };
    e.total++;
    if (r.status in e) (e as unknown as Record<string, number>)[r.status]++;
    m.set(r.kind, e);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}
