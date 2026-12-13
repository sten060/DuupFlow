"use client";

import { Fragment, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "@/lib/i18n/context";
import { planRank, type PaidPlan } from "@/lib/plans";
import { getFpTid } from "@/lib/firstpromoter";
import { Badge, Button, Card, Input } from "@/components/ui";
import { PLAN_PRICES } from "@/lib/pricing-display";

type Interval = "monthly" | "yearly";

/** Prix affichés, en euros PAR MOIS — l'annuel montre son équivalent mensuel
 *  (13/28/70/141 €), comme la page tarifs publique (source : lib/pricing-display). Les montants réellement
 *  facturés viennent de Stripe, jamais d'ici. */
const PRIX: Record<PaidPlan, { monthly: number; yearly: number }> = {
  starter: { monthly: 19, yearly: 13 },
  solo: { monthly: PLAN_PRICES.solo.monthly, yearly: PLAN_PRICES.solo.yearlyPerMonth },
  pro: { monthly: PLAN_PRICES.pro.monthly, yearly: PLAN_PRICES.pro.yearlyPerMonth },
  agency: { monthly: PLAN_PRICES.agency.monthly, yearly: PLAN_PRICES.agency.yearlyPerMonth },
};

/* Les trois briques ci-dessous sont le PENDANT des cartes de la page tarifs
   publique (src/app/[locale]/pricing/page.tsx) : même icône, même pastille de
   check, mêmes points. Un abonné qui a choisi son plan sur le site doit
   retrouver exactement la même carte dans l'app — sinon il se demande s'il
   achète bien la même chose. Seules les couleurs passent par les variables de
   thème, pour tenir en clair comme en sombre. */

/** Teinte d'un plan, toujours un token du design system. */
type PlanTone = "primary" | "accent";
const TONE: Record<PlanTone, string> = {
  primary: "border-primary/25 bg-primary/10 text-primary",
  accent: "border-accent/25 bg-accent/10 text-accent",
};

function CheckIcon({ tone }: { tone: PlanTone }) {
  return (
    <span className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${TONE[tone]}`}>
      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}

/** Icônes de plan : un anneau (se lancer), deux (l'original et sa copie),
 *  trois (la duplication à l'échelle). */
function PlanIcon({ plan, tone }: { plan: PaidPlan; tone: PlanTone }) {
  return (
    <div className={`h-11 w-11 rounded-card flex items-center justify-center shrink-0 border ${TONE[tone]}`}>
      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {plan === "agency" ? (
          <><circle cx="8.5" cy="8.5" r="4" /><circle cx="15.5" cy="8.5" r="4" /><circle cx="8.5" cy="15.5" r="4" /><circle cx="15.5" cy="15.5" r="4" /></>
        ) : plan === "starter" ? (
          <circle cx="12" cy="12" r="6" />
        ) : plan === "solo" ? (
          <><circle cx="9" cy="12" r="5" /><circle cx="15" cy="12" r="5" /></>
        ) : (
          <><circle cx="12" cy="8" r="4.3" /><circle cx="8" cy="15" r="4.3" /><circle cx="16" cy="15" r="4.3" /></>
        )}
      </svg>
    </div>
  );
}

/**
 * Sélecteur de plans Solo / Pro / Agence — le SEUL endroit où l'on change de
 * plan dans l'app.
 *
 * Trois cartes + une bascule Mensuel / Annuel. Starter n'est plus vendu : sa
 * carte n'apparaît que pour un abonné Starter actuel (sa carte « Plan actuel »). Le plan (et l'intervalle) en
 * cours porte la mention « Plan actuel » ; tout le reste est cliquable, dans
 * les deux sens.
 *
 * Routage — jamais de second abonnement créé :
 *   · Free            → /api/stripe/checkout (avec code promo optionnel)
 *   · palier au-dessus, ou passage à l'ANNUEL → /api/stripe/upgrade
 *     (prorata encaissé tout de suite, même abonnement)
 *   · palier en dessous, ou retour au MENSUEL → /api/stripe/downgrade
 *     (appliqué à l'échéance : ce qui est payé reste dû au user)
 *
 * ⚠️ Une montée est FACTURÉE SUR-LE-CHAMP. On ne déclenche donc jamais le
 * paiement sur un simple clic : un écran de confirmation affiche d'abord le
 * montant réel, récupéré auprès de Stripe (/api/stripe/upgrade-preview).
 *
 * Rendu en portal sur document.body. Utilisé depuis /dashboard/abonnement,
 * /dashboard/ai-detection et les modales de quota atteint (images / vidéos).
 */
export default function UpgradePlanModal({
  open,
  onClose,
  currentPlan = "free",
  currentInterval = null,
}: {
  open: boolean;
  onClose: () => void;
  /** The user's current plan — drives "Plan actuel" + safe routing for paid users. */
  currentPlan?: "free" | PaidPlan;
  /**
   * Intervalle de facturation en cours. `null` = INCONNU, et c'est le défaut :
   * seule la page Plan & facturation lit l'abonnement Stripe. Les autres
   * appelants (modales de quota atteint) l'ignorent — sans ce null, un abonné
   * ANNUEL y verrait « Revenir au mensuel » sur son propre plan et pourrait
   * quitter son engagement d'un clic, sans l'avoir demandé.
   */
  currentInterval?: Interval | null;
}) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState<PaidPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Intervalle choisi dans la bascule. Il s'ouvre sur celui de l'abonnement en
  // cours : un abonné annuel doit se reconnaître dans ce qu'il voit.
  // (Nommé `intervalle` : `setInterval` masquerait la fonction globale.)
  const [intervalle, setIntervalle] = useState<Interval>(currentInterval ?? "monthly");
  useEffect(() => { setIntervalle(currentInterval ?? "monthly"); }, [currentInterval, open]);

  // Écran de confirmation d'une MONTÉE (facturée immédiatement) : le plan visé
  // et le montant renvoyé par Stripe.
  const [confirmFor, setConfirmFor] = useState<PaidPlan | null>(null);
  const [apercu, setApercu] = useState<{ dueNowCents: number; recurringCents: number; currency: string } | null>(null);
  const [apercuLoading, setApercuLoading] = useState(false);

  // Promo-code step (Free users only): clicking a plan opens this sub-view where
  // the user can enter a partner/promo code before paying.
  const [promoFor, setPromoFor] = useState<PaidPlan | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoState, setPromoState] = useState<"idle" | "validating" | "valid" | "invalid">("idle");
  const [promoMessage, setPromoMessage] = useState("");

  if (!open || !mounted) return null;

  const isFree = currentPlan === "free";

  const ALL_PLANS: {
    id: PaidPlan;
    name: string;
    desc: string;
    price: string;
    tone: PlanTone;
    features: string[];
    popular?: boolean;
  }[] = [
    {
      id: "starter",
      name: t("tarifs.planStarter"),
      desc: t("tarifs.starterDesc"),
      price: `${PRIX.starter[intervalle]} €`,
      tone: "primary",
      features: [
        t("tarifs.starterFeature1"),
        t("tarifs.starterFeature2"),
        t("tarifs.starterFeature3"),
        t("tarifs.soloFeature8"),
        t("tarifs.featExport1080"),
      ],
    },
    {
      id: "solo",
      name: t("tarifs.planSolo"),
      desc: t("tarifs.soloDesc"),
      price: `${PRIX.solo[intervalle]} €`,
      tone: "primary",
      features: [
        t("tarifs.soloFeature1"),
        t("tarifs.soloFeature2"),
        t("tarifs.soloFeature3"),
        t("tarifs.tokensSolo"),
        t("tarifs.soloFeature4"),
        t("tarifs.soloFeature8"),
        t("tarifs.featDriveExport"),
        t("tarifs.featExport4k"),
      ],
    },
    {
      id: "pro",
      name: t("tarifs.planPro"),
      desc: t("tarifs.proDesc"),
      price: `${PRIX.pro[intervalle]} €`,
      tone: "accent",
      // « Tout le plan Solo » + ce qui s'ajoute (pas de redite du Solo).
      features: [
        t("tarifs.proIncludesSolo"),
        t("tarifs.proFeature1"),
        t("tarifs.proFeature2"),
        t("tarifs.proFeature3"),
        t("tarifs.featTexts"),
        t("tarifs.featFastEdit"),
        t("tarifs.tokensPro"),
        t("tarifs.proFeature6"),
        t("tarifs.featWorkspacesPro"),
        t("tarifs.featRoles"),
        t("tarifs.featAdminView"),
        t("tarifs.proFeature8"),
        t("tarifs.proFeature9"),
        t("tarifs.featExport4k"),
      ],
      popular: true,
    },
    {
      id: "agency",
      name: t("tarifs.planAgency"),
      desc: t("tarifs.agencyDesc"),
      price: `${PRIX.agency[intervalle]} €`,
      tone: "primary",
      // « Tout le plan Pro » + ce qui s'ajoute : pas de redite des points du Pro.
      features: [
        t("tarifs.agencyFeature1"),
        t("tarifs.tokensAgency"),
        t("tarifs.agencyFeature2"),
        t("tarifs.featWorkspacesAgency"),
        t("tarifs.agencyOnboarding"),
      ],
    },
  ];
  // Starter n'est plus vendu : seul un abonné Starter voit encore sa carte.
  const PLANS = ALL_PLANS.filter((p) => p.id !== "starter" || currentPlan === "starter");

  function openPromo(plan: PaidPlan) {
    setPromoFor(plan);
    setPromoInput("");
    setPromoState("idle");
    setPromoMessage("");
    setError(null);
  }

  async function validatePromoCode(code: string) {
    const c = code.trim().toUpperCase();
    if (!c) { setPromoState("idle"); setPromoMessage(""); return; }
    setPromoState("validating");
    try {
      const res = await fetch(`/api/promo/validate?code=${encodeURIComponent(c)}`);
      const data = await res.json();
      if (data.valid) {
        setPromoState("valid");
        setPromoMessage(data.message ?? t("dashboard.plans.promoValid"));
      } else {
        setPromoState("invalid");
        setPromoMessage(t("dashboard.plans.promoInvalid"));
      }
    } catch {
      setPromoState("idle");
    }
  }

  /** L'abonnement visé est-il celui qu'on a déjà ? (plan ET intervalle)
   *  Intervalle inconnu → le plan suffit : on n'invente pas un changement
   *  d'engagement qu'on serait incapable de vérifier. */
  function estActuel(id: PaidPlan): boolean {
    return id === currentPlan && (currentInterval === null || intervalle === currentInterval);
  }

  /** Une MONTÉE = palier supérieur, ou même palier en passant à l'annuel.
   *  C'est le seul cas encaissé sur-le-champ — d'où la confirmation. */
  function estMontee(id: PaidPlan): boolean {
    if (isFree) return true;
    const r = planRank(id) - planRank(currentPlan);
    if (r > 0) return true;
    return r === 0 && currentInterval === "monthly" && intervalle === "yearly";
    // (currentInterval === null → false : cf. estActuel, le bouton est inactif.)
  }

  // Paid user changing tier — prorated upgrade or next-cycle downgrade, keeping
  // the same subscription (going through checkout would create a 2nd one).
  async function changePlan(target: PaidPlan) {
    const isUpgrade = estMontee(target);
    setLoading(target);
    setError(null);
    try {
      const res = await fetch(isUpgrade ? "/api/stripe/upgrade" : "/api/stripe/downgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: target, billing: intervalle }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.location.reload();
      } else {
        setError(data.error ?? t("dashboard.plans.errorGeneric"));
        setLoading(null);
      }
    } catch {
      setError(t("dashboard.plans.errorNetwork"));
      setLoading(null);
    }
  }

  async function startCheckout(targetPlan: PaidPlan, promoCode?: string) {
    setLoading(targetPlan);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // noTrial: this is an in-app upgrade by an existing (free) user — the
        // 3-day trial is a new-signup acquisition offer only.
        body: JSON.stringify({ plan: targetPlan, billing: intervalle, noTrial: true, ...(promoCode ? { promo_code: promoCode } : {}), ...(getFpTid() ? { fp_tid: getFpTid() } : {}) }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
      } else {
        setError(data.error ?? t("dashboard.plans.errorNetwork"));
        setLoading(null);
      }
    } catch {
      setError(t("dashboard.plans.errorNetwork"));
      setLoading(null);
    }
  }

  function chooseLabel(id: PaidPlan): string {
    if (estActuel(id)) return t("dashboard.plans.currentPlan");
    if (loading === id) {
      return estMontee(id) && !isFree ? t("dashboard.plans.upgrading") : t("dashboard.plans.redirecting");
    }
    // Même palier, intervalle différent : l'action n'est pas « choisir un plan »
    // mais changer d'engagement — le bouton doit le dire.
    if (!isFree && id === currentPlan) {
      return intervalle === "yearly"
        ? t("dashboard.plans.switchToYearly")
        : t("dashboard.plans.switchToMonthly");
    }
    if (!isFree && planRank(id) < planRank(currentPlan)) return t("dashboard.plans.downgradeTo");
    return id === "starter"
      ? t("dashboard.plans.chooseStarter")
      : id === "solo"
      ? t("dashboard.plans.chooseSolo")
      : id === "agency"
      ? t("dashboard.plans.chooseAgency")
      : t("dashboard.plans.choosePro");
  }

  /** Demande à Stripe ce que cette montée coûte MAINTENANT, puis affiche
   *  l'écran de confirmation. Aucun encaissement tant qu'il n'est pas validé. */
  async function ouvrirConfirmation(id: PaidPlan) {
    setConfirmFor(id);
    setApercu(null);
    setApercuLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/stripe/upgrade-preview?plan=${id}&billing=${intervalle}`);
      const d = await res.json();
      if (typeof d?.dueNowCents === "number") setApercu(d);
    } catch { /* montant indisponible : la confirmation reste affichable */ }
    setApercuLoading(false);
  }

  function onCardClick(id: PaidPlan) {
    if (estActuel(id)) return;
    if (isFree) { openPromo(id); return; }
    // Montée = paiement immédiat → on montre d'abord le montant.
    // Descente = appliquée à l'échéance, rien n'est débité → direct.
    if (estMontee(id)) void ouvrirConfirmation(id);
    else changePlan(id);
  }

  const promoMeta = promoFor ? PLANS.find((p) => p.id === promoFor)! : null;
  const confirmMeta = confirmFor ? PLANS.find((p) => p.id === confirmFor)! : null;

  const euros = (cents: number, devise = "EUR") =>
    new Intl.NumberFormat("fr-FR", { style: "currency", currency: devise, maximumFractionDigits: 2 }).format(cents / 100);

  /* Écran de confirmation d'une montée. Fonction et non composant : un
     composant défini ici serait remonté à chaque rendu du parent. */
  function confirmationView() {
    if (!confirmMeta) return null;
    return (
      <div className="space-y-4">
        <Card padding="none" className="px-4 py-3 flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">{confirmMeta.name}</p>
            <p className="text-sm text-ink-muted mt-0.5">
              {intervalle === "yearly" ? t("tarifs.billingYearly") : t("tarifs.billingMonthly")}
            </p>
          </div>
          <div className="flex items-baseline gap-1 shrink-0">
            <span className="text-2xl font-bold text-ink">{confirmMeta.price}</span>
            <span className="text-ink-muted text-xs">{t("dashboard.plans.perMonth")}</span>
          </div>
        </Card>

        {/* Le montant réel, tel que Stripe le facturera dans l'instant. */}
        <div className="rounded-card border border-primary/20 bg-primary/5 px-4 py-3.5">
          {apercuLoading ? (
            <p className="text-sm text-ink-muted">{t("dashboard.plans.confirmComputing")}</p>
          ) : apercu ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium text-ink">{t("dashboard.plans.confirmDueNow")}</span>
                <span className="text-xl font-bold text-ink">{euros(apercu.dueNowCents, apercu.currency)}</span>
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                {t("dashboard.plans.confirmThen", {
                  price: euros(apercu.recurringCents, apercu.currency),
                  per: intervalle === "yearly" ? t("dashboard.plans.perYear") : t("dashboard.plans.perMonth"),
                })}
              </p>
              <p className="mt-1 text-xs text-ink-muted">{t("dashboard.plans.confirmProrata")}</p>
            </>
          ) : (
            <p className="text-sm text-ink-muted">{t("dashboard.plans.confirmUnavailable")}</p>
          )}
        </div>

        <Button
          variant="special"
          fullWidth
          onClick={() => changePlan(confirmFor!)}
          disabled={apercuLoading}
          loading={loading !== null}
        >
          {loading !== null ? t("dashboard.plans.upgrading") : t("dashboard.plans.confirmCta")}
        </Button>
        <button
          type="button"
          onClick={() => { setConfirmFor(null); setApercu(null); }}
          disabled={loading !== null}
          className="w-full text-center text-xs text-ink-muted hover:text-ink transition disabled:opacity-40"
        >
          ← {t("dashboard.plans.promoBack")}
        </button>
        <p className="text-center text-xs text-ink-muted">{t("dashboard.plans.secure")}</p>
      </div>
    );
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={() => loading === null && onClose()}
    >
      <div
        className="w-full max-w-6xl max-h-[92vh] overflow-y-auto rounded-card border border-line bg-surface p-7 space-y-6 shadow-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">{t("dashboard.plans.title")}</h2>
            <p className="text-sm text-ink mt-1">
              {t("dashboard.plans.subtitle")}
            </p>
          </div>
          <Button
            variant="secondary"
            iconOnly
            onClick={() => loading === null && onClose()}
            disabled={loading !== null}
            className="shrink-0"
            aria-label={t("dashboard.plans.closeAria")}
          >
            <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </Button>
        </div>

        {error && (
          <div className="rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2 text-xs text-danger">
            {error}
          </div>
        )}

        {confirmFor !== null ? (
        confirmationView()
        ) : promoFor === null ? (
        <>
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-1 rounded-control border border-line bg-subtle p-1">
            {([["monthly", t("tarifs.billingMonthly")], ["yearly", t("tarifs.billingYearly")]] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setIntervalle(id as Interval)}
                disabled={loading !== null}
                className={`rounded-field px-4 py-1.5 text-sm font-semibold transition disabled:opacity-50 ${
                  intervalle === id ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"
                }`}
              >
                {label}
                {id === "yearly" && (
                  <span className="ml-1.5 text-xs font-bold text-success">
                    {t("tarifs.yearlyBadge")}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className={`grid grid-cols-1 gap-6 ${PLANS.length > 3 ? "md:grid-cols-2 xl:grid-cols-4" : "md:grid-cols-3"}`}>
          {PLANS.map((p) => (
            <Card
              key={p.id}
              variant={p.popular ? "featured" : "default"}
              padding="none"
              className="relative flex flex-col"
            >
              {/* Pastille « le plus populaire », posée sur le bord de la carte. */}
              {p.popular && (
                <div className="absolute -top-3.5 right-5 z-20">
                  {/* Fond plein (bg-surface) : la pastille de base est translucide,
                      le trait du bord de la carte se voyait à travers le texte. */}
                  <Badge variant="accent" className="bg-surface shadow-1 ring-1 ring-accent/30">{t("tarifs.mostPopular")}</Badge>
                </div>
              )}

              <div className="relative z-10 flex flex-1 flex-col p-6">
                <PlanIcon plan={p.id} tone={p.tone} />
                <h3 className="mt-4 text-lg font-bold text-ink">{p.name}</h3>
                <p className="mt-1 text-sm text-ink-muted">{p.desc}</p>

                <div className="mb-5 mt-4">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-4xl font-bold text-ink">{p.price}</span>
                    <span className="text-sm text-ink-muted">{t("dashboard.plans.perMonth")}</span>
                    {intervalle === "yearly" && (
                      <span className="text-lg text-ink-muted line-through">{PRIX[p.id].monthly} €</span>
                    )}
                  </div>
                  {/* Hauteur réservée : sans elle, les trois cartes se
                      décalent d'une ligne au passage à l'annuel. */}
                  <p className="mt-1.5 h-4 text-xs text-ink-muted">
                    {intervalle === "yearly" ? t("tarifs.yearlyFreeMonth") : ""}
                  </p>
                </div>

                {/* Le bouton passe AU-DESSUS de la liste, comme sur la landing :
                    l'action est visible sans avoir à parcourir les points. */}
                {/* Un seul « special » dans la modale : la carte mise en avant.
                    Plan actuel et passage à un palier inférieur → secondaire. */}
                <Button
                  fullWidth
                  variant={
                    estActuel(p.id) || (!isFree && planRank(p.id) < planRank(currentPlan))
                      ? "secondary"
                      : p.popular ? "special" : "primary"
                  }
                  onClick={() => onCardClick(p.id)}
                  disabled={loading !== null || estActuel(p.id)}
                >
                  {chooseLabel(p.id)}
                </Button>

                <ul className="mt-6 flex-1 space-y-3">
                  {(p.id === "solo" || p.id === "starter") && (
                    <li className="flex items-start gap-3 text-sm font-medium text-ink">
                      <img src="/claude-color.svg" alt="Claude" className="mt-0.5 h-5 w-5 shrink-0 object-contain" />
                      {t("tarifs.featAiEditor")}
                    </li>
                  )}
                  {p.features.map((f, i) => (
                    <Fragment key={i}>
                      <li className="flex items-start gap-3 text-sm text-ink">
                        <CheckIcon tone={p.tone} />
                        {f}
                      </li>
                      {/* Éditeur IA : en tête pour Starter/Solo, juste après « Tout le plan Solo » pour Pro. */}
                      {i === 0 && p.id === "pro" && (
                        <li className="flex items-start gap-3 text-sm font-medium text-ink">
                          <img src="/claude-color.svg" alt="Claude" className="mt-0.5 h-5 w-5 shrink-0 object-contain" />
                          {t("tarifs.featAiEditor")}
                        </li>
                      )}
                    </Fragment>
                  ))}
                  {/* Drive, compresseur, scraper : Starter/Solo seulement
                      (« Tout le plan Solo » / « Tout le plan Pro » les couvrent). */}
                  {(p.id === "solo" || p.id === "starter") && (
                  <>
                  <li className="flex items-start gap-3 text-sm text-ink">
                    <img src="/app/icons8-google-drive-96.png" alt="Google Drive" className="mt-0.5 h-5 w-5 shrink-0 object-contain" />
                    {t("tarifs.featGoogleDrive")}
                  </li>
                  <li className="flex items-start gap-3 text-sm text-ink">
                    <CheckIcon tone={p.tone} />
                    {t("tarifs.featCompressor")}
                  </li>
                  <li className="flex items-start gap-3 text-sm text-ink">
                    <CheckIcon tone={p.tone} />
                    {t("tarifs.featScraper")}
                  </li>
                  </>
                  )}
                </ul>
              </div>
            </Card>
          ))}
        </div>

        <p className="text-center text-xs text-ink">
          {t("dashboard.plans.secure")}
        </p>
        </>
        ) : (
        <div className="space-y-4">
          {/* Selected plan summary */}
          <Card padding="none" className="px-4 py-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                {promoMeta?.name}
              </p>
              <p className="text-sm text-ink-muted mt-0.5">{t("dashboard.plans.promoTitle")}</p>
            </div>
            <div className="flex items-baseline gap-1 shrink-0">
              <span className="text-2xl font-bold text-ink">{promoMeta?.price}</span>
              <span className="text-ink-muted text-xs">{t("dashboard.plans.perMonth")}</span>
            </div>
          </Card>

          <p className="text-xs text-ink-muted">{t("dashboard.plans.promoSubtitle")}</p>

          {/* Promo code input */}
          <div className="flex gap-2">
            <Input
              type="text"
              value={promoInput}
              onChange={(e) => { setPromoInput(e.target.value.toUpperCase()); setPromoState("idle"); setPromoMessage(""); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); validatePromoCode(promoInput); } }}
              placeholder={t("dashboard.plans.promoPlaceholder")}
              invalid={promoState === "invalid"}
              className={`flex-1 ${promoState === "valid" ? "border-success" : ""}`}
            />
            <Button
              variant="secondary"
              onClick={() => validatePromoCode(promoInput)}
              disabled={!promoInput.trim()}
              loading={promoState === "validating"}
              className="shrink-0"
            >
              {promoState === "validating" ? "..." : t("dashboard.plans.promoApply")}
            </Button>
          </div>
          {promoMessage && (
            <p className={`text-xs ${promoState === "valid" ? "text-success" : "text-danger"}`}>
              {promoState === "valid" && "✓ "}{promoMessage}
            </p>
          )}

          {/* Continue to Stripe */}
          <Button
            variant="special"
            fullWidth
            onClick={() => startCheckout(promoFor, promoInput.trim() ? promoInput.trim().toUpperCase() : undefined)}
            loading={loading !== null}
          >
            {loading !== null ? t("dashboard.plans.redirecting") : t("dashboard.plans.promoContinue")}
          </Button>

          <button
            type="button"
            onClick={() => setPromoFor(null)}
            disabled={loading !== null}
            className="w-full text-center text-xs text-ink-muted hover:text-ink transition disabled:opacity-40"
          >
            ← {t("dashboard.plans.promoBack")}
          </button>

          <p className="text-center text-xs text-ink-muted">{t("dashboard.plans.secure")}</p>
        </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
