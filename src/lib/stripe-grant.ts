// Décide si une session Stripe Checkout donne droit à un plan payant.
// Utilisé par la page de confirmation (/api/stripe/verify-session).
//
// Règle : SEUL un abonnement actif (ou en essai) MAINTENANT, appartenant au
// compte connecté, avec un plan connu, débloque un plan.
//
// Avant (faille, jamais exploitée — vérifié le 04/12/2026) : « payment_status =
// paid » suffisait. Une recharge de tokens (5 €, paiement unique) ouverte sur la
// page de confirmation donnait le plan Pro À VIE (plan par défaut « pro », aucun
// abonnement à résilier), et rouvrir la page d'un ancien abonnement résilié
// réactivait le plan gratuitement.

import type Stripe from "stripe";
import { getStripe, planFromPriceId } from "@/lib/stripe";
import { isPaidPlan, type PaidPlan } from "@/lib/plans";

export type SessionGrant =
  | {
      ok: true;
      plan: PaidPlan;
      subscriptionId: string;
      customerId: string | null;
      affiliateCode: string | null;
      session: Stripe.Checkout.Session;
    }
  | {
      ok: false;
      reason: "not_found" | "wrong_user" | "not_a_subscription" | "no_subscription" | "subscription_unreadable" | "subscription_inactive" | "unknown_plan";
      paymentStatus?: string;
      subscriptionStatus?: string;
    };

export async function checkSessionGrant(sessionId: string, userId: string): Promise<SessionGrant> {
  let session: Stripe.Checkout.Session;
  try {
    session = await getStripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription", "customer"] });
  } catch (err) {
    console.error("[stripe-grant] session introuvable:", sessionId, err);
    return { ok: false, reason: "not_found" };
  }
  const paymentStatus = session.payment_status;

  if (session.client_reference_id !== userId) {
    console.error(`[stripe-grant] session ${sessionId} de ${session.client_reference_id}, demandée par ${userId}`);
    return { ok: false, reason: "wrong_user" };
  }
  if (session.mode !== "subscription") {
    console.warn(`[stripe-grant] refusé : session ${sessionId} mode=${session.mode} (pas un abonnement)`);
    return { ok: false, reason: "not_a_subscription", paymentStatus };
  }
  const subscriptionId =
    typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
  if (!subscriptionId) return { ok: false, reason: "no_subscription", paymentStatus };

  // Relu chez Stripe (pas la version jointe à la session) : c'est l'état ACTUEL qui compte.
  let sub: Stripe.Subscription;
  try {
    sub = await getStripe().subscriptions.retrieve(subscriptionId, { expand: ["items.data.price"] });
  } catch (err) {
    console.error("[stripe-grant] abonnement illisible:", subscriptionId, err);
    return { ok: false, reason: "subscription_unreadable", paymentStatus };
  }
  if (sub.status !== "active" && sub.status !== "trialing") {
    // incomplete → paiement en cours, la page réessaie ; canceled → rien à rendre.
    return { ok: false, reason: "subscription_inactive", paymentStatus, subscriptionStatus: sub.status };
  }
  const owner = sub.metadata?.supabase_user_id;
  if (owner && owner !== userId) {
    console.error(`[stripe-grant] abonnement ${subscriptionId} de ${owner}, demandé par ${userId}`);
    return { ok: false, reason: "wrong_user" };
  }

  // Plan : celui du PRIX réellement facturé, sinon les métadonnées. Jamais de
  // plan « par défaut » : un plan inconnu ne débloque rien.
  const priceId = sub.items?.data?.[0]?.price?.id ?? "";
  const plan: PaidPlan | null =
    planFromPriceId(priceId) ??
    (isPaidPlan(sub.metadata?.plan) ? sub.metadata.plan : isPaidPlan(session.metadata?.plan) ? session.metadata.plan : null);
  if (!plan) {
    console.error(`[stripe-grant] plan introuvable pour ${subscriptionId} (price=${priceId})`);
    return { ok: false, reason: "unknown_plan", paymentStatus, subscriptionStatus: sub.status };
  }

  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;
  return { ok: true, plan, subscriptionId, customerId, affiliateCode: session.metadata?.affiliate_code ?? null, session };
}
