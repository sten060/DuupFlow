// Vérifie la règle de la page de confirmation (src/lib/stripe-grant.ts) sur de
// VRAIES sessions Stripe — LECTURE SEULE, rien n'est écrit nulle part.
//   npx tsx scripts/stripe-grant-check.mts
import fs from "fs";
for (const l of fs.readFileSync(".env.local", "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, ""); }
const { checkSessionGrant } = await import("../src/lib/stripe-grant");
const Stripe = (await import("stripe")).default;
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

let fails = 0;
const ok = (c: boolean, l: string) => { console.log(`${c ? "✅" : "❌"} ${l}`); if (!c) fails++; };
const topups: any[] = [], activeSubs: any[] = [], deadSubs: any[] = [];
for await (const s of stripe.checkout.sessions.list({ limit: 100, status: "complete", expand: ["data.subscription"] })) {
  if (!s.client_reference_id) continue;
  if (s.metadata?.type === "ai_topup") topups.push(s);
  else if (s.mode === "subscription" && s.subscription && typeof s.subscription !== "string") {
    (["active", "trialing"].includes(s.subscription.status) ? activeSubs : deadSubs).push(s);
  }
  if (topups.length >= 3 && activeSubs.length >= 3 && deadSubs.length >= 3) break;
}
for (const s of topups) {
  const g = await checkSessionGrant(s.id, s.client_reference_id);
  ok(!g.ok && g.reason === "not_a_subscription", `recharge de ${(s.amount_total ?? 0) / 100}€ → refusée (${g.ok ? "ACCORDÉE !" : g.reason})`);
}
for (const s of deadSubs) {
  const g = await checkSessionGrant(s.id, s.client_reference_id);
  ok(!g.ok && g.reason === "subscription_inactive", `ancien abonnement ${(s.subscription as any).status} → refusé (${g.ok ? "ACCORDÉ !" : g.reason})`);
}
for (const s of activeSubs) {
  const g = await checkSessionGrant(s.id, s.client_reference_id);
  ok(g.ok, `abonnement actif → accordé (${g.ok ? g.plan : g.reason})`);
  const other = await checkSessionGrant(s.id, "00000000-0000-0000-0000-000000000000");
  ok(!other.ok && other.reason === "wrong_user", "même session, autre compte → refusée");
}
console.log(fails ? `\n❌ ${fails} échec(s)` : "\n✅ règle de confirmation OK");
process.exit(fails ? 1 : 0);
