/* ══════════════════════════════════════════════════════════════════════
 * <ApiMcpCompare> — le bloc « API Cloud + MCP dès 99 €/mois ».
 * Par défaut il ne parle QUE de DuupFlow (plans Solo / Pro / Agence) : décision
 * Sten, on ne cite pas un autre SaaS hors de sa page dédiée.
 * `competitor` (page /metaghost-alternative uniquement) : ajoute la
 * comparaison avec MetaGhost (prix des plans, features — rien d'autre).
 *
 * Sources : src/lib/pricing-display.ts (prix DuupFlow + faits MetaGhost).
 * Design system : Card, Badge, tokens uniquement.
 * ══════════════════════════════════════════════════════════════════════ */

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import Link from "@/components/LocaleLink";
import { PLAN_PRICES, METAGHOST_PLANS, METAGHOST_CHECKED, eur } from "@/lib/pricing-display";

type Lang = "fr" | "en";

const T = {
  fr: {
    badge: "API + MCP inclus",
    title: "L'API Cloud + MCP dès 99 €/mois",
    lead: "Chez DuupFlow, l'API Cloud et le connecteur MCP sont inclus dès le plan Pro à 99 €. Chez MetaGhost, il faut le plan Scale à 199 $/mois.",
    leadNeutral: "L'API Cloud et le connecteur MCP pour Claude sont inclus dans l'abonnement, sans supplément. Le connecteur MCP dès Solo, l'API Cloud dès Pro.",
    colIncluded: "Inclus",
    colPlanNeutral: "Plan",
    rows: { solo: "Connecteur MCP pour Claude", pro: "API Cloud + connecteur MCP", agency: "API Cloud + connecteur MCP" },
    planNames: { solo: "Solo", pro: "Pro", agency: "Agence" },
    noteNeutral: "Prix mensuels hors offre annuelle.",
    colPlan: "Plan nécessaire pour l'API Cloud + MCP",
    colPrice: "Prix mensuel",
    duupflow: "DuupFlow — plan Pro",
    metaghost: "MetaGhost — plan Scale",
    detailTitle: "Les plans MetaGhost en détail",
    note: `Prix MetaGhost en dollars, issus de metaghost.io (${METAGHOST_CHECKED.fr}). Prix DuupFlow en euros, hors offre annuelle.`,
    pricing: "Voir les tarifs DuupFlow",
  },
  en: {
    badge: "API + MCP included",
    title: "Cloud API + MCP from €99/month",
    lead: "With DuupFlow, the Cloud API and the MCP connector are included from the Pro plan at €99. With MetaGhost, you need the Scale plan at $199/month.",
    leadNeutral: "The Cloud API and the MCP connector for Claude come with your subscription, at no extra cost. MCP connector from Solo, Cloud API from Pro.",
    colIncluded: "Included",
    colPlanNeutral: "Plan",
    rows: { solo: "MCP connector for Claude", pro: "Cloud API + MCP connector", agency: "Cloud API + MCP connector" },
    planNames: { solo: "Solo", pro: "Pro", agency: "Agency" },
    noteNeutral: "Monthly prices, without the annual offer.",
    colPlan: "Plan you need for Cloud API + MCP",
    colPrice: "Monthly price",
    duupflow: "DuupFlow — Pro plan",
    metaghost: "MetaGhost — Scale plan",
    detailTitle: "MetaGhost plans in detail",
    note: `MetaGhost prices in US dollars, from metaghost.io (${METAGHOST_CHECKED.en}). DuupFlow prices in euros, monthly billing.`,
    pricing: "See DuupFlow pricing",
  },
} as const;

export default function ApiMcpCompare({ lang, competitor = false, showMetaghostDetail = false, className }: {
  lang: Lang;
  /** Compare avec MetaGhost (page /metaghost-alternative uniquement). */
  competitor?: boolean;
  /** Ajoute la ligne détaillée des 3 plans MetaGhost (page MetaGhost). */
  showMetaghostDetail?: boolean;
  className?: string;
}) {
  const t = T[lang];
  const scale = METAGHOST_PLANS.find((p) => p.name === "Scale")!;
  if (!competitor) {
    const plans = (["solo", "pro", "agency"] as const);
    return (
      <Card padding="none" className={`overflow-hidden text-left ${className ?? ""}`}>
        <div className="p-6">
          <Badge variant="primary">{t.badge}</Badge>
          <h2 className="mt-3 text-2xl font-semibold text-ink">{t.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{t.leadNeutral}</p>
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[480px] border-collapse text-left text-sm">
            <thead>
              <tr className="bg-subtle">
                <th scope="col" className="px-6 py-3 font-semibold text-ink">{t.colPlanNeutral}</th>
                <th scope="col" className="px-6 py-3 font-semibold text-ink">{t.colIncluded}</th>
                <th scope="col" className="px-6 py-3 text-right font-semibold text-ink">{t.colPrice}</th>
              </tr>
            </thead>
            <tbody>
              {plans.map((k) => {
                const hi = k === "pro";
                return (
                  <tr key={k} className={`border-t border-line ${hi ? "bg-primary/[0.06]" : ""}`}>
                    <th scope="row" className={`px-6 py-4 font-semibold ${hi ? "text-primary" : "text-ink"}`}>{t.planNames[k]}</th>
                    <td className={`px-6 py-4 ${hi ? "text-primary" : "text-ink-muted"}`}>{t.rows[k]}</td>
                    <td className={`px-6 py-4 text-right text-xl font-bold ${hi ? "text-primary" : "text-ink"}`}>{eur(PLAN_PRICES[k].monthly, lang)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col gap-2 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-muted">{t.noteNeutral}</p>
        </div>
      </Card>
    );
  }
  return (
    <Card padding="none" className={`overflow-hidden text-left ${className ?? ""}`}>
      <div className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Badge variant="primary">{t.badge}</Badge>
          <h2 className="mt-3 text-2xl font-semibold text-ink">{t.title}</h2>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{t.lead}</p>
        </div>
      </div>

      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[480px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-subtle">
              <th scope="col" className="px-6 py-3 font-semibold text-ink">{t.colPlan}</th>
              <th scope="col" className="px-6 py-3 text-right font-semibold text-ink">{t.colPrice}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line bg-primary/[0.06]">
              <th scope="row" className="px-6 py-4 font-semibold text-primary">{t.duupflow}</th>
              <td className="px-6 py-4 text-right text-2xl font-bold text-primary">{eur(PLAN_PRICES.pro.monthly, lang)}</td>
            </tr>
            <tr className="border-t border-line">
              <th scope="row" className="px-6 py-4 font-medium text-ink">{t.metaghost}</th>
              <td className="px-6 py-4 text-right text-2xl font-semibold text-ink-muted">${scale.priceUsd}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {showMetaghostDetail && (
        <div className="border-t border-line p-6">
          <p className="text-sm font-semibold text-ink">{t.detailTitle}</p>
          <ul className="mt-3 grid gap-2 sm:grid-cols-3">
            {METAGHOST_PLANS.map((p) => (
              <li key={p.name} className="rounded-field border border-line bg-subtle px-4 py-3">
                <p className="text-sm font-semibold text-ink">{p.name} · ${p.priceUsd}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{p.api[lang]}</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2 border-t border-line px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-ink-muted">{t.note}</p>
        <Link href="/pricing" className="shrink-0 text-sm font-medium text-primary hover:underline">{t.pricing}</Link>
      </div>
    </Card>
  );
}
