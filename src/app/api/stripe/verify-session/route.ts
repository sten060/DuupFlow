import { NextRequest, NextResponse } from "next/server";
import { checkSessionGrant } from "@/lib/stripe-grant";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { moveToActiveClient } from "@/lib/brevo";
import { getServerT } from "@/lib/i18n/server";
import { resetUsageForNewSubscription } from "@/lib/usage";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const t = await getServerT();
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    console.error("[verify-session] Auth error:", authError?.message ?? "no user");
    return NextResponse.json({ error: t("errors.auth.notAuthenticated") }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Body invalide" }, { status: 400 });
  }

  const { sessionId } = body as { sessionId?: string };
  if (!sessionId || typeof sessionId !== "string") {
    console.error("[verify-session] Missing sessionId");
    return NextResponse.json({ error: "session_id manquant" }, { status: 400 });
  }

  console.log(`[verify-session] user=${user.id} session=${sessionId}`);

  const grant = await checkSessionGrant(sessionId, user.id);
  if (!grant.ok) {
    if (grant.reason === "not_found") return NextResponse.json({ error: t("errors.billing.stripeSessionNotFound") }, { status: 404 });
    if (grant.reason === "wrong_user") return NextResponse.json({ error: t("errors.billing.sessionUnauthorized") }, { status: 403 });
    if (grant.reason === "not_a_subscription") return NextResponse.json({ paid: false, reason: grant.reason }, { status: 400 });
    return NextResponse.json({ paid: false, reason: grant.reason, payment_status: grant.paymentStatus, subscription_status: grant.subscriptionStatus });
  }
  const { plan, subscriptionId, customerId, affiliateCode, session } = grant;
  console.log(`[verify-session] plan=${plan} subscriptionId=${subscriptionId} customerId=${customerId}`);

  const admin = createAdminClient();

  // Nouvel abonnement = nouveau cycle → compteurs à zéro. Idempotent (comparé à
  // l'abonnement déjà enregistré) : recharger cette page ne réinitialise rien.
  // Uniquement pour un paiement RÉCENT : rejouer l'id d'une vieille session
  // (ancien abonnement ≠ abonnement actuel) offrirait sinon un quota neuf.
  const sessionAgeSec = Date.now() / 1000 - (session.created ?? 0);
  if (sessionAgeSec < 60 * 60) {
    await resetUsageForNewSubscription(user.id, subscriptionId).catch((err) =>
      console.error("[verify-session] resetUsageForNewSubscription failed:", err),
    );
  }

  // .select() renvoie les lignes modifiées → si le tableau est vide,
  // le profil n'existe pas encore et l'update n'a touché aucune ligne.
  const { data: updatedRows, error: updateError } = await admin.from("profiles").update({
    has_paid: true,
    plan,
    // Stocker les IDs Stripe immédiatement — indispensable pour que
    // customer.subscription.deleted ne churn pas un utilisateur dont
    // stripe_subscription_id est encore null.
    ...(customerId ? { stripe_customer_id: customerId } : {}),
    ...(subscriptionId ? { stripe_subscription_id: subscriptionId, subscription_period_start: new Date().toISOString() } : {}),
    email_sequence: "active",
    email_sequence_updated_at: new Date().toISOString(),
    ...(affiliateCode ? { affiliate_code: affiliateCode } : {}),
  }).eq("id", user.id).select("id");

  if (updateError) {
    console.error("[verify-session] Supabase update error:", updateError);
    return NextResponse.json({ error: t("errors.billing.supabaseUpdateFailed"), detail: updateError.message }, { status: 500 });
  }

  if (!updatedRows || updatedRows.length === 0) {
    // Le profil n'existe pas encore — on le crée via upsert
    console.warn(`[verify-session] Aucune ligne mise à jour pour user ${user.id} — tentative d'upsert`);
    const { error: upsertError } = await admin.from("profiles").upsert({
      id: user.id,
      has_paid: true,
      plan,
      ...(customerId ? { stripe_customer_id: customerId } : {}),
      ...(subscriptionId ? { stripe_subscription_id: subscriptionId, subscription_period_start: new Date().toISOString() } : {}),
      email_sequence: "active",
      email_sequence_updated_at: new Date().toISOString(),
      ...(affiliateCode ? { affiliate_code: affiliateCode } : {}),
    });
    if (upsertError) {
      console.error("[verify-session] Supabase upsert error:", upsertError);
      return NextResponse.json({ error: t("errors.billing.profileCreateFailed"), detail: upsertError.message }, { status: 500 });
    }
  }

  console.log(`[verify-session] has_paid=true set for user ${user.id}`);

  // Déclencher la séquence Brevo (en arrière-plan)
  const [{ data: authUser }, { data: profile }] = await Promise.all([
    admin.auth.admin.getUserById(user.id),
    admin.from("profiles").select("first_name").eq("id", user.id).single(),
  ]);
  const email = authUser?.user?.email;
  if (email) {
    const name = profile?.first_name ?? "";
    moveToActiveClient(email, name).catch(console.error);
  }

  return NextResponse.json({ paid: true });
}
