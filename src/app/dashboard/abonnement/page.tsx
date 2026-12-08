import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, planFromPriceId, planFromAmount } from "@/lib/stripe";
import { planRank as tierRank, type PaidPlan, type PlanType } from "@/lib/plans";
import { etatCredits } from "@/lib/trial-credits";
import { redirect } from "next/navigation";
import AbonnementClient from "./AbonnementClient";

export const dynamic = "force-dynamic";

function resolvePlanFromPrice(priceId: string, unitAmount: number | null): PaidPlan | null {
  // 1. Match by env var (most precise) — mensuels ET annuels.
  // 2. Fallback by price amount — 19/39/99/249 € et 156/336/840/2 112 €.
  return planFromPriceId(priceId) ?? planFromAmount(unitAmount);
}

export default async function AbonnementPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminClient();

  const { data: profile } = await admin
    .from("profiles")
    .select("plan, stripe_customer_id, stripe_subscription_id, subscription_period_start, is_guest, has_paid, payment_overdue, payment_overdue_since, paused_plan")
    .eq("id", user.id)
    .single();

  if (profile?.is_guest) redirect("/dashboard/settings");

  // Default to "free" when profile has no plan set (new tier rollout).
  // Legacy users with has_paid + null plan are treated as "pro" elsewhere
  // (src/lib/usage.ts). Stripe sync below will overwrite if needed.
  let plan = (profile?.plan as PlanType | null) ?? "free";
  let stripeCustomerId = profile?.stripe_customer_id ?? null;
  const subscriptionPeriodStart = profile?.subscription_period_start ?? null;
  let cancelAtPeriodEnd = false;
  let cancelAt: number | null = null;
  // Trial-aware billing: for a trialing sub, current_period_end === trial_end
  // (the date of the FIRST charge), not the monthly renewal a month out.
  let currentPeriodEnd: number | null = null;
  let isTrialing = false;
  // Intervalle de facturation en cours, lu sur le prix Stripe : c'est lui qui
  // décide sur quelle position s'ouvre la bascule Mensuel / Annuel.
  let billingInterval: "monthly" | "yearly" = "monthly";

  // Sync plan & customer_id from Stripe (fixes wrong plan in DB)
  if (profile?.stripe_subscription_id || stripeCustomerId || profile?.has_paid) {
    try {
      // Resolve Stripe customer ID if missing
      if (!stripeCustomerId && user.email) {
        const customers = await getStripe().customers.list({ email: user.email, limit: 1 });
        const found = customers.data[0];
        if (found) {
          stripeCustomerId = found.id;
          await admin.from("profiles").update({ stripe_customer_id: found.id }).eq("id", user.id);
        }
      }

      // Fetch subscriptions for this customer to detect duplicates.
      // NOTE: status must NOT be "active" — that filter EXCLUDES trialing
      // subscriptions, so trial users lost their real period end / trial state
      // (and fell back to the wrong "period_start + 1 month" date). We list all
      // and keep the ones that grant access (active or trialing).
      let allActiveSubs: import("stripe").default.Subscription[] = [];
      if (stripeCustomerId) {
        const list = await getStripe().subscriptions.list({
          customer: stripeCustomerId,
          status: "all",
          limit: 10,
          expand: ["data.items.data.price"],
        });
        allActiveSubs = list.data.filter(
          (s) => s.status === "active" || s.status === "trialing"
        );
      } else if (profile?.stripe_subscription_id) {
        // Fallback: retrieve the known subscription directly
        const sub = await getStripe().subscriptions.retrieve(
          profile.stripe_subscription_id,
          { expand: ["items.data.price"] }
        );
        if (sub.status === "active" || sub.status === "trialing") {
          allActiveSubs = [sub];
        }
      }

      let sub: import("stripe").default.Subscription | null = null;

      if (allActiveSubs.length > 1) {
        // Multiple active subscriptions — keep the best plan (Pro > Solo) and cancel the rest
        const planRank = (s: import("stripe").default.Subscription) => {
          const priceId = s.items.data[0]?.price?.id ?? "";
          const amount = s.items.data[0]?.price?.unit_amount ?? 0;
          const r = resolvePlanFromPrice(priceId, amount);
          // Keep the highest tier: agency > pro > solo > starter
          return r ? tierRank(r) : 0;
        };
        // Sort: best plan first, then most recently created
        allActiveSubs.sort((a, b) => {
          const rankDiff = planRank(b) - planRank(a);
          if (rankDiff !== 0) return rankDiff;
          return b.created - a.created;
        });
        sub = allActiveSubs[0];
        // Cancel all others
        for (const dupe of allActiveSubs.slice(1)) {
          await getStripe().subscriptions.cancel(dupe.id).catch(console.error);
        }
      } else {
        sub = allActiveSubs[0] ?? null;
      }

      if (sub && (sub.status === "active" || sub.status === "trialing")) {
        const price = sub.items.data[0]?.price;
        const priceId = price?.id ?? "";
        const unitAmount = price?.unit_amount ?? null;
        const stripePlan = resolvePlanFromPrice(priceId, unitAmount);
        const stripeCustomer = typeof sub.customer === "string" ? sub.customer : (sub.customer as any)?.id ?? null;

        // Mensuel ou annuel, d'après le prix réellement facturé.
        billingInterval = price?.recurring?.interval === "year" ? "yearly" : "monthly";
        // Read cancellation-at-period-end state
        cancelAtPeriodEnd = sub.cancel_at_period_end;
        cancelAt = sub.cancel_at ?? null;
        // Billing period end (= next charge date) + trial state, straight from Stripe.
        // current_period_end isn't on the pinned Stripe type — read it via cast
        // (same pattern as the webhook route for version-shifted fields).
        currentPeriodEnd =
          (sub as unknown as { current_period_end?: number }).current_period_end ?? null;
        isTrialing = sub.status === "trialing";

        const updates: Record<string, unknown> = {};
        if (stripePlan && stripePlan !== plan) { updates.plan = stripePlan; plan = stripePlan; }
        if (stripeCustomer && stripeCustomer !== stripeCustomerId) { updates.stripe_customer_id = stripeCustomer; stripeCustomerId = stripeCustomer; }
        if (sub.id !== profile?.stripe_subscription_id) { updates.stripe_subscription_id = sub.id; }
        // Restore has_paid if a valid active subscription exists (e.g. after erroneous churn)
        if (!profile?.has_paid) updates.has_paid = true;
        if (Object.keys(updates).length > 0) {
          const { error: syncErr } = await admin.from("profiles").update(updates).eq("id", user.id);
          // Silencieux = piège : un plan refusé par profiles_plan_check (cf. mig.
          // 054) laisserait l'utilisateur sur ses anciens quotas sans trace.
          if (syncErr) {
            console.error(
              `[abonnement] sync Stripe→profil ÉCHOUÉ user=${user.id} plan=${stripePlan}:`,
              syncErr.message,
              syncErr.code,
            );
          }
        }
      }
    } catch {
      // Stripe unreachable – use DB values
    }
  }

  // Show portal buttons if customer exists OR if user has an active paid plan
  const hasStripePortal = !!stripeCustomerId || !!profile?.has_paid;
  const subscriptionPeriodStart2 = subscriptionPeriodStart;

  let usage: { images: number; videos: number; ai_signatures: number } | null = null;
  if (plan) {
    const { data: usageRow } = await admin
      .from("usage_tracking")
      .select("images_count, videos_count, ai_signatures_count")
      .eq("user_id", user.id)
      .single();

    usage = {
      images: usageRow?.images_count ?? 0,
      videos: usageRow?.videos_count ?? 0,
      ai_signatures: usageRow?.ai_signatures_count ?? 0,
    };
  }

  // Crédits d'essai — résolus côté serveur : la page connaît déjà le plan
  // effectif, inutile de faire redescendre un appel au navigateur pour ça.
  const etat = await etatCredits(user.id, plan);
  const trialCredits = etat.restants > 0 ? { restants: etat.restants, total: etat.total } : null;

  return (
    <AbonnementClient
      plan={plan}
      usage={usage}
      hasStripePortal={hasStripePortal}
      subscriptionPeriodStart={subscriptionPeriodStart2}
      cancelAtPeriodEnd={cancelAtPeriodEnd}
      cancelAt={cancelAt}
      currentPeriodEnd={currentPeriodEnd}
      isTrialing={isTrialing}
      billingInterval={billingInterval}
      trialCredits={trialCredits}
      overdue={
        profile?.payment_overdue
          ? {
              since: (profile.payment_overdue_since as string | null) ?? null,
              pausedPlan: (profile.paused_plan as string | null) ?? null,
            }
          : null
      }
    />
  );
}
