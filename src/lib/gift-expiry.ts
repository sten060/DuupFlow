// Plans OFFERTS à durée limitée (essai Pro de 15 jours…), sans Stripe.
//
// L'admin « Offrir un plan » peut fixer une durée : la date de fin va dans
// profiles.trial_end (colonne qui existe déjà, utilisée par Stripe pour SES
// essais). Pour un compte SANS abonnement Stripe, rien d'autre n'écrit ce champ :
// passé cette date, ce ménage remet le compte en gratuit.
//
// Ne touche JAMAIS un compte qui a un stripe_subscription_id (son plan et son
// trial_end appartiennent à Stripe), ni un plan offert sans durée (trial_end vide).
import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export async function expireGiftedPlans(): Promise<number> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await db
    .from("profiles")
    .select("id,plan")
    .is("stripe_subscription_id", null)
    .not("trial_end", "is", null)
    .lt("trial_end", now)
    .neq("plan", "free");
  if (error || !data?.length) return 0;
  let n = 0;
  for (const p of data) {
    const { error: e } = await db.from("profiles")
      .update({ plan: "free", has_paid: false, trial_end: null })
      .eq("id", p.id)
      .is("stripe_subscription_id", null); // re-garde : un abonnement a pu arriver entre-temps
    if (e) { console.error("[gift-expiry]", p.id, e.message); continue; }
    n++;
    await db.from("admin_actions").insert({
      admin_user_id: null, admin_email: "système", target_user_id: p.id,
      action: "remove_plan", details: { from: p.plan, expired: true }, reason: "Fin du plan offert à durée limitée",
    }).then(() => {}, () => {});
  }
  if (n) console.log(`[gift-expiry] ${n} plan(s) offert(s) arrivé(s) à échéance → gratuit`);
  return n;
}
