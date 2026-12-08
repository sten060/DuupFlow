import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getServerT } from "@/lib/i18n/server";
import { syncStripeStateIfStale } from "@/lib/billing-sync";

export const dynamic = "force-dynamic";

/**
 * « Payer maintenant » — called from PaymentOverdueModal.
 *
 * Charges the unpaid subscription invoice right away instead of waiting for
 * Stripe's next automatic retry.
 *  • Success → { paid: true }. We re-sync from Stripe right away so the plan
 *    is restored before the page reloads (the `invoice.paid` webhook does the
 *    same thing a few seconds later — both paths are idempotent).
 *  • Card declined / 3-D Secure needed → { url } = Stripe's hosted invoice
 *    page, where the user can pay with another card and pass 3DS.
 *  • No open invoice → { paid: true, nothing: true } (already settled).
 */
function invoiceSubscriptionId(inv: Stripe.Invoice): string | null {
  // API 2024-06-20: invoice.subscription ; 2025+: parent.subscription_details
  const legacy = (inv as unknown as { subscription?: string | { id: string } | null }).subscription;
  if (typeof legacy === "string") return legacy;
  if (legacy && typeof legacy === "object") return legacy.id;
  const parent = (inv as unknown as {
    parent?: { subscription_details?: { subscription?: string } };
  }).parent;
  return parent?.subscription_details?.subscription ?? null;
}

export async function POST() {
  const t = await getServerT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: t("errors.auth.notAuthenticated") }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("stripe_customer_id, stripe_subscription_id")
    .eq("id", user.id)
    .single();

  if (!profile?.stripe_customer_id) {
    return NextResponse.json(
      { error: t("errors.billing.noStripeSubscription") },
      { status: 404 }
    );
  }

  const stripe = getStripe();
  const { data: openInvoices } = await stripe.invoices.list({
    customer: profile.stripe_customer_id,
    status: "open",
    limit: 10,
  });

  // ONLY the current subscription's invoice. A leftover open invoice from an
  // old/canceled subscription must never be charged here: paying it would
  // take money without restoring anything (seen in prod: 39 € invoice of a
  // dead sub, 9 failed attempts, no subscription left on the profile).
  const invoice = profile.stripe_subscription_id
    ? openInvoices.find(
        (inv) => invoiceSubscriptionId(inv) === profile.stripe_subscription_id
      )
    : undefined;

  if (!profile.stripe_subscription_id) {
    return NextResponse.json(
      { error: t("errors.billing.noActiveSubscription") },
      { status: 404 }
    );
  }

  if (!invoice?.id) {
    await syncStripeStateIfStale(user.id, { bypassCache: true });
    return NextResponse.json({ paid: true, nothing: true });
  }

  try {
    const paid = await stripe.invoices.pay(invoice.id);
    if (paid.status === "paid") {
      await syncStripeStateIfStale(user.id, { bypassCache: true });
      return NextResponse.json({ paid: true });
    }
  } catch (e) {
    // card_declined, authentication_required, no payment method… → hosted page
    console.warn("[pay-overdue] direct charge failed", {
      invoice: invoice.id,
      code: (e as { code?: string })?.code,
    });
  }

  if (invoice.hosted_invoice_url) {
    return NextResponse.json({ paid: false, url: invoice.hosted_invoice_url });
  }

  return NextResponse.json(
    { error: t("dashboard.paymentOverdue.payFailed") },
    { status: 402 }
  );
}
