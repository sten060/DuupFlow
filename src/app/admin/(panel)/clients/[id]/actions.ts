"use server";

// Actions de l'admin sur un client. Chaque action :
//   · revérifie l'accès complet (connecté + liste + confirmé par email) ;
//   · exige une raison (gardée dans l'historique) ;
//   · est écrite dans admin_actions (qui, quoi, sur qui, pourquoi).

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin/guard";
import { logAdminAction } from "@/lib/admin/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { releaseUsage, type UsageType } from "@/lib/usage";
import { recordTransaction } from "@/lib/tokens-server";
import { TOKENS_PER_CENT } from "@/lib/tokens";
import { isPaidPlan } from "@/lib/plans";

export type ActionResult = { ok: boolean; message: string };

const UUID = /^[0-9a-f-]{36}$/i;
const LIVE = new Set(["active", "trialing", "past_due"]);

async function begin(userId: string, reason: string) {
  const admin = await requireAdmin();
  if (!UUID.test(userId)) throw new Error("Client introuvable.");
  const why = reason.trim();
  if (why.length < 3) throw new Error("Indique une raison (elle reste dans l'historique).");
  const { data: profile } = await createAdminClient()
    .from("profiles")
    .select("id,plan,is_guest,stripe_subscription_id,subscription_status")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) throw new Error("Client introuvable.");
  return { admin, why, profile };
}

function done(userId: string, message: string): ActionResult {
  revalidatePath(`/admin/clients/${userId}`);
  revalidatePath("/admin");
  return { ok: true, message };
}
const fail = (e: unknown): ActionResult => ({ ok: false, message: (e as Error)?.message || "Action impossible." });

/** Rend N unités de quota du mois (vidéos, images ou masquage IA). */
export async function refundQuota(userId: string, type: UsageType, amount: number, reason: string): Promise<ActionResult> {
  try {
    const { admin, why } = await begin(userId, reason);
    if (!["videos", "images", "ai_signatures"].includes(type)) throw new Error("Type de quota inconnu.");
    const n = Math.floor(Number(amount));
    if (!(n >= 1 && n <= 10_000)) throw new Error("Nombre invalide (1 à 10 000).");
    await releaseUsage(userId, type, n);
    await logAdminAction({ admin, targetUserId: userId, action: "refund_quota", details: { type, amount: n }, reason: why });
    const label = type === "videos" ? "vidéo(s)" : type === "images" ? "image(s)" : "masquage(s) IA";
    return done(userId, `✅ ${n} ${label} rendue(s) au client.`);
  } catch (e) { return fail(e); }
}

/** Remet les compteurs du mois à zéro (sans décaler la date de renouvellement). */
export async function resetCounters(userId: string, reason: string): Promise<ActionResult> {
  try {
    const { admin, why } = await begin(userId, reason);
    const db = createAdminClient();
    const { data: before } = await db.from("usage_tracking").select("videos_count,images_count,ai_signatures_count").eq("user_id", userId).maybeSingle();
    if (!before) return { ok: true, message: "Ce client n'a encore rien consommé : rien à remettre à zéro." };
    const { error } = await db.from("usage_tracking").update({ videos_count: 0, images_count: 0, ai_signatures_count: 0, updated_at: new Date().toISOString() }).eq("user_id", userId);
    if (error) throw new Error(error.message);
    await logAdminAction({ admin, targetUserId: userId, action: "reset_counters", details: { before }, reason: why });
    return done(userId, "✅ Compteurs du mois remis à zéro.");
  } catch (e) { return fail(e); }
}

/** Offre des tokens IA (montant en tokens, comme affiché dans l'app). */
export async function giftTokens(userId: string, tokens: number, reason: string): Promise<ActionResult> {
  try {
    const { admin, why } = await begin(userId, reason);
    const t = Math.floor(Number(tokens));
    if (!(t >= TOKENS_PER_CENT && t <= 10_000_000)) throw new Error(`Montant invalide (${TOKENS_PER_CENT} à 10 000 000 tokens).`);
    const cents = Math.round(t / TOKENS_PER_CENT);
    const res = await recordTransaction({ userId, deltaCents: cents, reason: "topup_admin", metadata: { by: admin.email, reason: why } });
    if (!res.ok) throw new Error(res.error);
    await logAdminAction({ admin, targetUserId: userId, action: "gift_tokens", details: { tokens: cents * TOKENS_PER_CENT, cents }, reason: why });
    return done(userId, `✅ ${(cents * TOKENS_PER_CENT).toLocaleString("fr-FR")} tokens offerts.`);
  } catch (e) { return fail(e); }
}

/** Offre un plan, sans Stripe. `days` : durée (essai) — à échéance, le compte
 *  repasse en gratuit tout seul (lib/gift-expiry). 0 = sans limite (jusqu'au retrait). */
export async function giftPlan(userId: string, plan: string, reason: string, days = 0): Promise<ActionResult> {
  try {
    const { admin, why, profile } = await begin(userId, reason);
    if (!isPaidPlan(plan)) throw new Error("Plan inconnu.");
    if (profile.is_guest) throw new Error("C'est un invité : il hérite du plan de son hôte. Offre le plan à l'hôte.");
    if (profile.stripe_subscription_id && LIVE.has(String(profile.subscription_status))) {
      throw new Error("Ce client a un abonnement Stripe en cours : Stripe réécrirait son plan. Change-le depuis Stripe.");
    }
    const d = Math.floor(Number(days)) || 0;
    if (d < 0 || d > 365) throw new Error("Durée invalide (0 à 365 jours).");
    const until = d ? new Date(Date.now() + d * 86400_000).toISOString() : null;
    const { error } = await createAdminClient().from("profiles").update({
      plan, has_paid: true, payment_overdue: false, paused_plan: null, pending_plan: null, trial_end: until,
    }).eq("id", userId);
    if (error) throw new Error(error.message);
    await logAdminAction({ admin, targetUserId: userId, action: "gift_plan", details: { from: profile.plan, to: plan, ...(d ? { days: d, until } : {}) }, reason: why });
    return done(userId, d
      ? `✅ Plan ${plan} offert ${d} jours, jusqu'au ${new Date(until!).toLocaleDateString("fr-FR")}. Ensuite, retour au gratuit automatique.`
      : `✅ Plan ${plan} offert. Il prend effet immédiatement.`);
  } catch (e) { return fail(e); }
}

/** Retire un plan offert (retour au gratuit). */
export async function removeGiftedPlan(userId: string, reason: string): Promise<ActionResult> {
  try {
    const { admin, why, profile } = await begin(userId, reason);
    if (profile.stripe_subscription_id && LIVE.has(String(profile.subscription_status))) {
      throw new Error("Ce client paie via Stripe : c'est son abonnement Stripe qu'il faut résilier.");
    }
    if (!isPaidPlan(profile.plan)) throw new Error("Ce client est déjà sur le plan gratuit.");
    const { error } = await createAdminClient().from("profiles").update({ plan: "free", has_paid: false, trial_end: null }).eq("id", userId);
    if (error) throw new Error(error.message);
    await logAdminAction({ admin, targetUserId: userId, action: "remove_plan", details: { from: profile.plan }, reason: why });
    return done(userId, "✅ Plan retiré : le client est repassé en gratuit.");
  } catch (e) { return fail(e); }
}
