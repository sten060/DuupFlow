/* ══════════════════════════════════════════════════════════════════════
 * Prix AFFICHÉS de DuupFlow — source unique pour le site (pricing, pages
 * « alternative », doc API, schémas SEO).
 * ----------------------------------------------------------------------
 * ⚠️ Affichage uniquement. Ce que le client paie vraiment vient des prix
 * Stripe (env STRIPE_PRICE_ID_*). Changer un chiffre ici NE change PAS la
 * facturation : mettre Stripe à jour en même temps (voir docs/pricing-stripe.md).
 *
 * Grille décembre 2026 : Pro 99 € · Agence 199 € (au lieu de 249 €),
 * 7 sièges (au lieu de 10). Annuel : −29 % arrondi (comme Solo/Pro).
 * ══════════════════════════════════════════════════════════════════════ */

export type DisplayPlan = "solo" | "pro" | "agency";

/** Prix mensuels en euros (abonnement mensuel / équivalent mensuel en annuel). */
export const PLAN_PRICES: Record<DisplayPlan, { monthly: number; yearlyPerMonth: number; yearlyTotal: number }> = {
  solo: { monthly: 39, yearlyPerMonth: 28, yearlyTotal: 336 },
  pro: { monthly: 99, yearlyPerMonth: 70, yearlyTotal: 840 },
  // 199 × 0,71 ≈ 141 €/mois → 1 692 €/an. À VALIDER par Sten avant création du prix Stripe annuel.
  agency: { monthly: 199, yearlyPerMonth: 141, yearlyTotal: 1692 },
};

/** Sièges invités affichés pour l'Agence (la limite technique est dans src/lib/plans.ts). */
export const AGENCY_SEATS = 7;
export const AGENCY_WORKSPACES = 15;

/** « 99 € » (fr) / « €99 » (en). */
export function eur(amount: number, lang: "fr" | "en"): string {
  return lang === "fr" ? `${amount} €` : `€${amount}`;
}

/* ── Concurrent de référence pour l'API : MetaGhost ───────────────────
 * Faits fournis par Sten (décembre 2026), à utiliser TELS QUELS :
 *   Pro 99 $       → pas d'API
 *   Business 139 $ → API locale uniquement (logiciel desktop)
 *   Scale 199 $    → API Cloud + MCP
 * À revérifier sur metaghost.io avant toute modification. */
export const METAGHOST_PLANS = [
  { name: "Pro", priceUsd: 99, api: { fr: "Pas d'API", en: "No API" } },
  { name: "Business", priceUsd: 139, api: { fr: "API locale uniquement (logiciel desktop)", en: "Local API only (desktop software)" } },
  { name: "Scale", priceUsd: 199, api: { fr: "API Cloud + MCP", en: "Cloud API + MCP" } },
] as const;
export const METAGHOST_CHECKED = { fr: "décembre 2026", en: "December 2026" };
