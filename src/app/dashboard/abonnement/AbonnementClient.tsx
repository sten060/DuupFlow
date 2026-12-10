"use client";

import { useEffect, useState } from "react";
import PayOverdueBanner from "./PayOverdueBanner";
import { getPlanLimits, hasProFeatures, PLAN_LABELS, type PlanType } from "@/lib/plans";
import { useTranslation } from "@/lib/i18n/context";
import UpgradePlanModal from "../components/UpgradePlanModal";
import TokensPanel from "./TokensPanel";
import { Badge, Button, Card, Textarea } from "@/components/ui";
import { PLAN_PRICES } from "@/lib/pricing-display";

/** Teinte d'une carte d'usage — mappée sur les tokens du design system. */
type Tone = "primary" | "accent" | "success" | "warning";
const TONE_CHIP: Record<Tone, string> = {
  primary: "bg-primary/10 border-primary/20 text-primary",
  accent: "bg-accent/10 border-accent/20 text-accent",
  success: "bg-success/10 border-success/20 text-success",
  warning: "bg-warning/10 border-warning/20 text-warning",
};
const TONE_BAR: Record<Tone, string> = {
  primary: "bg-primary",
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
};

function getRenewalDate(periodStart: string | null): string | null {
  if (!periodStart) return null;
  const renewal = new Date(periodStart);
  renewal.setMonth(renewal.getMonth() + 1);
  return renewal.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function getDaysUntilRenewal(periodStart: string | null): number | null {
  if (!periodStart) return null;
  const renewal = new Date(periodStart);
  renewal.setMonth(renewal.getMonth() + 1);
  return Math.max(0, Math.ceil((renewal.getTime() - Date.now()) / 86400000));
}

// Stripe gives the exact end-of-period timestamp (in seconds). During a trial
// this is the FIRST charge date (trial_end), not a month out — so we prefer it
// over the period_start + 1 month estimate whenever it's available.
function formatUnixDate(ts: number): string {
  return new Date(ts * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function getDaysUntilUnix(ts: number): number {
  return Math.max(0, Math.ceil((ts * 1000 - Date.now()) / 86400000));
}

function UsageStatCard({
  label, icon, current, limit, unlimited, tone,
}: {
  label: string;
  icon: React.ReactNode;
  current: number;
  limit: number;
  unlimited?: boolean;
  tone: Tone;
}) {
  const pct = unlimited ? 100 : limit > 0 ? Math.min(100, Math.round((current / limit) * 100)) : 0;
  const isNearLimit = !unlimited && pct >= 80;
  const isAtLimit = !unlimited && pct >= 100;
  const barClass = isAtLimit ? "bg-danger" : isNearLimit ? "bg-warning" : TONE_BAR[tone];

  return (
    <Card padding="sm">
      <div className="flex items-center gap-2 mb-2.5">
        <div
          className={`h-5 w-5 rounded-field border flex items-center justify-center shrink-0 ${TONE_CHIP[tone]}`}
       >
          {icon}
        </div>
        <span className="text-xs font-semibold tracking-[0.1em] uppercase text-ink-muted">
          {label}
        </span>
      </div>
      <p className="text-2xl font-bold text-ink tabular-nums leading-none">
        {current}
        <span className="text-sm font-medium text-ink-muted ml-1.5">
          / {unlimited ? "∞" : limit}
        </span>
      </p>
      <div className="mt-3 h-1.5 w-full rounded-full overflow-hidden bg-subtle">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${unlimited ? `${TONE_BAR[tone]} opacity-60` : barClass}`}
          style={{ width: unlimited ? "100%" : `${pct}%` }}
        />
      </div>
    </Card>
  );
}

export default function AbonnementClient({
  plan,
  usage,
  hasStripePortal,
  subscriptionPeriodStart,
  cancelAtPeriodEnd,
  cancelAt,
  currentPeriodEnd,
  isTrialing,
  billingInterval,
  trialCredits,
  overdue,
}: {
  plan: PlanType | null;
  usage: { images: number; videos: number; ai_signatures: number } | null;
  hasStripePortal: boolean;
  subscriptionPeriodStart: string | null;
  cancelAtPeriodEnd: boolean;
  cancelAt: number | null;
  currentPeriodEnd: number | null;
  isTrialing: boolean;
  /** Intervalle Stripe en cours — le sélecteur de plans s'ouvre dessus. */
  billingInterval: "monthly" | "yearly";
  /** Crédits d'essai (5 vidéos offertes le premier mois). `null` = pas
   *  concerné : autre plan, hors fenêtre, ou migration pas encore appliquée. */
  trialCredits: { restants: number; total: number } | null;
  /** Paiement en retard (profiles.payment_overdue). `null` = à jour → pas de bandeau. */
  overdue: { since: string | null; pausedPlan: string | null } | null;
}) {
  const { t, locale } = useTranslation();
  const [portalPaymentLoading, setPortalPaymentLoading] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [isCancelling, setIsCancelling] = useState(cancelAtPeriodEnd);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [showCancelStep1, setShowCancelStep1] = useState(false);
  /** Écran 2 : l'offre de plan inférieur, entre l'avertissement et l'avis. */
  const [showRetention, setShowRetention] = useState(false);
  const [showCancelStep2, setShowCancelStep2] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState("");
  // Le sélecteur de plans (Starter / Solo / Pro + bascule annuelle) : c'est la
  // SEULE porte de changement de plan, quel que soit le plan en cours. Avant,
  // « Changer son plan » ouvrait trois modales différentes selon l'abonnement —
  // un abonné Solo ne pouvait qu'aller vers Pro, un abonné Pro que redescendre
  // vers Solo, et personne ne pouvait passer au paiement annuel.
  const [showPlanPicker, setShowPlanPicker] = useState(false);
  const [view, setView] = useState<"plan" | "tokens">("plan");

  const cancelEndDate = cancelAt
    ? new Date(cancelAt * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;

  // Prefer Stripe's exact period end (accurate during a trial → first-charge
  // date); fall back to the period_start + 1 month estimate if it's missing.
  const renewalDate = currentPeriodEnd != null
    ? formatUnixDate(currentPeriodEnd)
    : getRenewalDate(subscriptionPeriodStart);
  const daysLeft = currentPeriodEnd != null
    ? getDaysUntilUnix(currentPeriodEnd)
    : getDaysUntilRenewal(subscriptionPeriodStart);
  const isUnlimited = hasProFeatures(plan);
  const isFree = plan === "free" || plan === null;

  // Auto-open the plan picker when arriving with ?upgrade=1 (e.g. from the API
  // page's "Passer au plan Pro" CTA). Same routing as the "Changer son plan"
  // button, then clean the URL so it doesn't re-open on refresh.
  useEffect(() => {
    let params: URLSearchParams | null = null;
    try { params = new URLSearchParams(window.location.search); } catch {}
    if (!params) return;
    // ?view=tokens → land directly on the Tokens tab (e.g. from the docs CTA).
    if (params.get("view") === "tokens") setView("tokens");
    // ?upgrade=1 → auto-open the plan picker (e.g. from the API "Passer au Pro" CTA).
    if (params.get("upgrade") === "1") setShowPlanPicker(true);
    if (params.get("view") || params.get("upgrade")) {
      try { window.history.replaceState({}, "", window.location.pathname); } catch {}
    }
  }, [isFree, plan]);

  // Identité visuelle par plan (aucun prix affiché ici, par choix produit).
  const planMeta = {
    free:    { tone: "success", label: "Free" },
    starter: { tone: "primary", label: "Starter" },
    solo:    { tone: "primary", label: "Solo" },
    pro:     { tone: "accent",  label: "Pro" },
    agency:  { tone: "primary", label: t("dashboard.plans.agencyLabel") },
  } as const;
  const meta = planMeta[plan ?? "free"];
  const planTone: Tone = meta.tone;

  // Quotas to display (Pro shows ∞; Starter/Solo/Free from PLAN_LIMITS)
  const quotaLimits = getPlanLimits(plan);

  async function openPortal(flow: "payment") {
    setPortalPaymentLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flow }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
      } else {
        setMsg({ type: "err", text: data.error ?? t("dashboard.subscription.portalError") });
      }
    } catch {
      setMsg({ type: "err", text: t("dashboard.subscription.networkError") });
    }
    setPortalPaymentLoading(false);
  }

  /* ── Rétention : plutôt que de partir, descendre d'un cran ──────────────
     Agence → Pro, Pro → Solo. Starter n'étant plus vendu, Solo n'a plus de
     palier payant en dessous : on ne propose rien plutôt que de proposer le
     plan gratuit, qui n'est pas une alternative mais la résiliation avec un
     autre nom. */
  const planInferieur = plan === "agency" ? "pro" : plan === "pro" ? "solo" : null;
  const PRIX_MOIS: Record<string, { monthly: number; yearly: number }> = {
    solo: { monthly: PLAN_PRICES.solo.monthly, yearly: PLAN_PRICES.solo.yearlyPerMonth },
    pro: { monthly: PLAN_PRICES.pro.monthly, yearly: PLAN_PRICES.pro.yearlyPerMonth },
  };
  const [retentionLoading, setRetentionLoading] = useState(false);

  /** Descend d'un palier. Le changement s'applique à l'échéance (proration
   *  "none" côté route) : le user garde ce qu'il a déjà payé. */
  async function garderAvecPlanInferieur() {
    if (!planInferieur) return;
    setRetentionLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/stripe/downgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planInferieur }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        window.location.reload();
        return;
      }
      setMsg({ type: "err", text: data.error ?? t("dashboard.subscription.downgradeError") });
      setShowRetention(false);
    } catch {
      setMsg({ type: "err", text: t("dashboard.subscription.networkError") });
      setShowRetention(false);
    }
    setRetentionLoading(false);
  }

  async function cancelSubscription() {
    setShowCancelStep2(false);
    setCancelLoading(true);
    setMsg(null);
    try {
      const res = await fetch("/api/stripe/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ feedback: cancelFeedback }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setIsCancelling(true);
        setCancelFeedback("");
        setMsg({ type: "ok", text: t("dashboard.subscription.cancelSuccess") });
      } else {
        setMsg({ type: "err", text: data.error ?? t("dashboard.subscription.cancelError") });
      }
    } catch {
      setMsg({ type: "err", text: t("dashboard.subscription.networkError") });
    }
    setCancelLoading(false);
  }

  if (!plan) {
    return (
      <main className="p-8 max-w-2xl">
        <div className="mb-8">
          <p className="text-xs font-medium text-ink-muted tracking-[0.14em] uppercase mb-1.5">{t("dashboard.home.dashboard")}</p>
          <h1 className="text-2xl font-semibold text-ink tracking-tight">{t("dashboard.subscription.title")}</h1>
        </div>
        <Card padding="lg" className="text-center">
          <p className="text-ink-muted mb-4">{t("dashboard.subscription.noSubscription")}</p>
          <Button variant="special" href="/checkout">
            {t("dashboard.subscription.choosePlan")}
          </Button>
        </Card>
      </main>
    );
  }

  return (
    <>
    <main className="px-4 py-6 sm:px-8 sm:py-8 2xl:px-12">
      {/* Header — screenshot style */}
      <div className="mb-8">
        <p className="text-xs font-medium text-ink-muted tracking-[0.14em] uppercase mb-2">
          {t("dashboard.subscription.eyebrow")}
        </p>
        <h1 className="text-3xl font-semibold text-ink tracking-tight">
          {t("dashboard.subscription.pageHeading")}
        </h1>
        <p className="text-sm text-ink-muted mt-2 max-w-xl leading-relaxed">
          {t("dashboard.subscription.pageSubtitle")}
        </p>
      </div>

      {/* Bandeau « Payer maintenant » — seulement si le paiement est en retard. */}
      {overdue && <PayOverdueBanner since={overdue.since} pausedPlan={overdue.pausedPlan} />}

      {/* Segmented toggle — switch the page between the plan view and the token view. */}
      <div className="inline-flex items-center gap-1 p-1 rounded-control mb-6 bg-subtle border border-line">
        {(["plan", "tokens"] as const).map((v) => {
          const active = view === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={[
                "px-4 py-1.5 text-sm font-semibold rounded-control transition-all",
                active ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink",
              ].join(" ")}
           >
              {v === "plan" ? t("dashboard.subscription.tabPlan") : t("dashboard.subscription.tabTokens")}
            </button>
          );
        })}
      </div>

      {view === "plan" && (
      <div className="space-y-5">
        {/* Plan card */}
        <Card>
          {/* Plan header — screenshot style: "Plan actuel" badge, plan name
              (no price, per spec), and the "Changer son plan" CTA beside it. */}
          <Badge variant={planTone} className="mb-4">
            {t("dashboard.subscription.currentPlan")}
          </Badge>
          <div className="flex flex-col items-start gap-3 mb-6 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div className="flex items-center gap-3">
              <p className="text-4xl font-bold text-ink leading-none">{meta.label}</p>
              {isTrialing && (
                <Badge variant="success" dot>
                  {t("dashboard.subscription.trialBadge")}
                </Badge>
              )}
            </div>
            <Button
              onClick={() => setShowPlanPicker(true)}
              className="shrink-0 w-full sm:w-auto"
              leftIcon={
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
                  <path d="M21 3v5h-5" />
                  <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
                  <path d="M3 21v-5h5" />
                </svg>
              }
           >
              {t("dashboard.subscription.changePlan")}
            </Button>
          </div>

          {/* Cancellation banner */}
          {isCancelling && (
            <div className="flex items-start gap-3 rounded-card border border-warning/25 bg-warning/5 px-4 py-3 mb-5">
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 mt-0.5 text-warning" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
              <div>
                <p className="text-xs font-semibold text-warning">{t("dashboard.subscription.cancelScheduled")}</p>
                <p className="text-xs mt-0.5 text-warning/75">
                  {cancelEndDate
                    ? t("dashboard.subscription.cancelScheduledDesc", { date: cancelEndDate })
                    : t("dashboard.subscription.cancelScheduledDescGeneric")}
                </p>
              </div>
            </div>
          )}

          {/* Renewal date */}
          {renewalDate && !isCancelling && (
            <div className="flex items-center justify-between rounded-card border border-line bg-subtle px-4 py-3 mb-5">
              <div className="flex items-center gap-2.5">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-muted shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <path d="M16 2v4M8 2v4M3 10h18" />
                </svg>
                <div>
                  <p className="text-xs text-ink-muted">
                    {isTrialing ? t("dashboard.subscription.firstPayment") : t("dashboard.subscription.nextRenewal")}
                  </p>
                  <p className="text-xs font-semibold text-ink-muted mt-0.5">{renewalDate}</p>
                </div>
              </div>
              {daysLeft !== null && (
                <Badge variant={daysLeft <= 3 ? "warning" : "neutral"} className="tabular-nums">
                  {locale === "en" ? `${daysLeft}d left` : `J-${daysLeft}`}
                </Badge>
              )}
            </div>
          )}

          {/* Plan gratuit : aucun quota (il ne produit rien — src/lib/free-plan.ts).
              Des cartes « 0 / 0 » n'auraient aucun sens : on explique plutôt. */}
          {isFree ? (
            <div className="rounded-card border border-primary/20 bg-primary/5 p-5">
              <p className="text-sm font-semibold text-ink">
                {locale === "en" ? "🔒 Free plan — explore only" : "🔒 Plan gratuit — exploration uniquement"}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
                {locale === "en"
                  ? "You can open and try every module. To duplicate, generate, compress or create variants, choose a plan."
                  : "Tu peux ouvrir et essayer tous les modules. Pour dupliquer, générer, compresser ou créer des variantes, choisis un plan."}
              </p>
              <Button
                variant="special"
                onClick={() => setShowPlanPicker(true)}
                className="mt-4"
             >
                {locale === "en" ? "See plans" : "Voir les plans"}
              </Button>
            </div>
          ) : (
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] uppercase text-ink-muted mb-4">
              {isUnlimited ? t("dashboard.subscription.usageUnlimited") : t("dashboard.subscription.usageThisMonth")}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <UsageStatCard
                label={t("dashboard.subscription.imagesDuplication")}
                icon={
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <polyline points="21 15 16 10 5 21" />
                  </svg>
                }
                current={usage?.images ?? 0}
                limit={quotaLimits.images}
                unlimited={isUnlimited}
                tone={planTone}
              />
              <UsageStatCard
                label={t("dashboard.subscription.videosDuplication")}
                icon={
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="2" y="5" width="14" height="14" rx="2" />
                    <path d="M16 9l5-3v12l-5-3V9z" />
                  </svg>
                }
                current={usage?.videos ?? 0}
                limit={quotaLimits.videos}
                unlimited={isUnlimited}
                tone="primary"
              />
              <UsageStatCard
                label={t("dashboard.subscription.aiSignatures")}
                icon={
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                }
                current={usage?.ai_signatures ?? 0}
                limit={quotaLimits.ai_signatures}
                unlimited={isUnlimited}
                tone="success"
              />
            </div>
            {/* ⚠️ Cette carte montrait ce qui RESTE (« 5 / 5 »), dans un gabarit
                dont la barre se remplit à mesure qu'on CONSOMME. Résultat :
                barre pleine et rouge dès le premier jour — lu, à juste titre,
                comme « tes 5 essais sont déjà partis ». On affiche donc la même
                chose que les trois cartes du dessus : le consommé sur le total. */}
            {trialCredits && trialCredits.restants > 0 && (
              <div className="mt-3">
                <UsageStatCard
                  label={t("dashboard.subscription.trialCredits")}
                  icon={
                    <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="8" width="18" height="13" rx="2" />
                      <path d="M12 8v13M3 12h18" />
                      <path d="M12 8S9.5 3.5 7.5 4.5 8 8 12 8zM12 8s2.5-4.5 4.5-3.5S16 8 12 8z" />
                    </svg>
                  }
                  current={trialCredits.total - trialCredits.restants}
                  limit={trialCredits.total}
                  tone="warning"
                />
                <p className="mt-2 text-xs leading-relaxed text-ink-muted">
                  {t("dashboard.subscription.trialCreditsNote", { n: trialCredits.restants })}
                </p>
              </div>
            )}

            {!isUnlimited && renewalDate && (
              <p className="mt-3 text-xs text-ink-muted leading-relaxed">
                {t("dashboard.subscription.resetDate", { date: renewalDate })}
              </p>
            )}
          </div>
          )}

          {/* Billing controls exist only for users with a Stripe customer
              (paid plans). Free users have none — so we skip the divider and
              the whole block to avoid an empty gap at the bottom of the card. */}
          {(hasStripePortal || msg) && (
            <>
              <div className="h-px bg-line my-5" />

              {msg && (
                <p
                  className={`text-xs px-3 py-2 rounded-field mb-4 ${
                    msg.type === "ok"
                      ? "text-success bg-success/10 border border-success/20"
                      : "text-danger bg-danger/10 border border-danger/20"
                  }`}
               >
                  {msg.text}
                </p>
              )}

              {hasStripePortal && (
                <div className="flex flex-wrap gap-2.5">
                  <Button
                    variant="secondary"
                    onClick={() => openPortal("payment")}
                    disabled={portalPaymentLoading}
                 >
                    {portalPaymentLoading ? (
                      t("dashboard.subscription.opening")
                    ) : (
                      <>
                        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                          <rect x="1" y="4" width="14" height="9" rx="2" />
                          <path d="M1 7h14" />
                        </svg>
                        {t("dashboard.subscription.managePayment")}
                      </>
                    )}
                  </Button>

                  {!isCancelling && (
                    <Button
                      variant="danger"
                      onClick={() => setShowCancelStep1(true)}
                      disabled={cancelLoading}
                    >
                      {cancelLoading ? (
                        t("dashboard.subscription.cancellingInProgress")
                      ) : (
                        <>
                          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="8" cy="8" r="6" />
                            <path d="M5 8h6" />
                          </svg>
                          {t("dashboard.subscription.cancelSubscription")}
                        </>
                      )}
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </Card>

        {/* Pro feature highlight for Solo */}
        {plan === "solo" && (
          <div className="rounded-card border border-primary/20 bg-primary/5 p-5">
            <p className="text-xs font-semibold text-primary uppercase tracking-wider mb-3">{t("dashboard.subscription.proAdvantages")}</p>
            <ul className="space-y-2 text-sm text-ink-muted">
              <li className="flex items-center gap-2">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M2 8l4 4 8-8" />
                </svg>
                {t("dashboard.subscription.proAdvUnlimited")}
              </li>
              <li className="flex items-center gap-2">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M2 8l4 4 8-8" />
                </svg>
                {t("dashboard.subscription.proAdvMembers")}
              </li>
              <li className="flex items-center gap-2">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 text-primary shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M2 8l4 4 8-8" />
                </svg>
                {t("dashboard.subscription.proAdvPriority")}
              </li>
            </ul>
          </div>
        )}
      </div>
      )}

      {/* Tokens — merged in from the former /dashboard/tokens module so the
          unified "Plan & token" page shows subscription + token balance. */}
      {view === "tokens" && <TokensPanel />}
    </main>

    {/* Cancel — Step 1 modal: are you sure? */}
    {/* ── RÉSILIATION EN TROIS TEMPS ────────────────────────────────────
        1. ce que tu perds  →  2. une alternative moins radicale  →  3. dis-nous
        pourquoi, puis confirme.

        L'offre de plan inférieur a SA propre fenêtre. Glissée dans l'écran
        d'avertissement, elle transformait une mise en garde en argumentaire de
        vente : deux messages contradictoires sur la même carte, et le user ne
        lisait plus ni l'un ni l'autre. Un écran = un message. ── */}
    {showCancelStep1 && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        style={{ backdropFilter: "blur(4px)" }}
        onClick={() => setShowCancelStep1(false)}
     >
        <div
          className="w-full max-w-2xl overflow-hidden rounded-card border border-line bg-surface shadow-2"
          onClick={(e) => e.stopPropagation()}
       >
          {/* En-tête : un halo ambré et une icône, pour que l'écran ait un ton
              — celui d'un avertissement, pas d'un formulaire. */}
          <div className="relative px-7 pb-6 pt-7 text-center">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-28"
              style={{ background: "radial-gradient(360px at 50% -20%, rgb(var(--ds-warning-rgb) / 0.20), transparent 70%)" }}
            />
            <span className="relative mx-auto mb-4 grid h-12 w-12 place-items-center rounded-card border border-warning/30 bg-warning/10 text-warning">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
                <path d="M12 9v4M12 17h.01" />
              </svg>
            </span>
            <h2 className="relative text-xl font-bold tracking-tight text-ink">
              {t("dashboard.subscription.cancelModalTitle")}
            </h2>
            <p className="relative mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
              {t("dashboard.subscription.cancelModalDesc")}
            </p>
          </div>

          {/* Ce qu'il perd, chaque point sur sa propre ligne encadrée. */}
          <div className="space-y-2.5 px-7">
            {[
              {
                ton: "border-warning/25 bg-warning/10 text-warning",
                icone: <><path d="M8 2v5l3 3" /><circle cx="8" cy="8" r="6" /></>,
                texte: isTrialing && renewalDate
                  ? t("dashboard.subscription.cancelModalTrialAccess", { date: renewalDate })
                  : t("dashboard.subscription.cancelModalAccessUntilEnd"),
              },
              {
                ton: "border-danger/25 bg-danger/5 text-danger",
                icone: <path d="M4 4l8 8M12 4l-8 8" />,
                texte: t("dashboard.subscription.cancelModalDataLost"),
              },
            ].map((l, i) => (
              <div key={i} className={`flex items-start gap-3 rounded-card border px-4 py-3 ${l.ton}`}>
                <svg viewBox="0 0 16 16" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  {l.icone}
                </svg>
                <span className="text-sm leading-relaxed text-ink-muted">{l.texte}</span>
              </div>
            ))}
          </div>

          <div className="flex gap-3 px-7 pb-7 pt-6">
            <Button
              onClick={() => setShowCancelStep1(false)}
              className="flex-1"
           >
              {t("dashboard.subscription.cancelButton")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setShowCancelStep1(false);
                // Pas d'offre à faire quand on est déjà au plan le plus bas :
                // on ne montre pas une fenêtre vide pour la forme.
                if (planInferieur) setShowRetention(true);
                else setShowCancelStep2(true);
              }}
              className="flex-1"
           >
              {t("dashboard.subscription.continueButton")}
            </Button>
          </div>
        </div>
      </div>
    )}

    {/* Étape 2 — l'alternative : descendre d'un cran plutôt que tout couper. */}
    {showRetention && planInferieur && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        style={{ backdropFilter: "blur(4px)" }}
        onClick={() => !retentionLoading && setShowRetention(false)}
     >
        <div
          className="w-full max-w-2xl overflow-hidden rounded-card border border-line bg-surface shadow-2"
          onClick={(e) => e.stopPropagation()}
       >
          <div className="relative px-7 pb-6 pt-7 text-center">
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-28"
              style={{ background: "radial-gradient(360px at 50% -20%, rgb(var(--ds-primary-rgb) / 0.22), transparent 70%)" }}
            />
            <h2 className="relative text-xl font-bold tracking-tight text-ink">
              {t("dashboard.subscription.keepTitle")}
            </h2>
            <p className="relative mx-auto mt-2 max-w-sm text-sm leading-relaxed text-ink-muted">
              {t("dashboard.subscription.keepLead")}
            </p>
          </div>

          <div className="px-7">
            <Card variant="subtle" padding="none" className="px-5 py-5">
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold leading-none text-ink">
                  {PRIX_MOIS[planInferieur][billingInterval]} €
                </span>
                <span className="text-sm text-ink-muted">{t("dashboard.subscription.perMonth")}</span>
                {billingInterval === "yearly" && (
                  <span className="text-lg text-ink-muted line-through">
                    {PRIX_MOIS[planInferieur].monthly} €
                  </span>
                )}
                <Badge variant="primary" className="ml-auto">
                  {PLAN_LABELS[planInferieur]}
                </Badge>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                {hasProFeatures(planInferieur)
                  ? t("dashboard.subscription.keepUnlimited")
                  : t("dashboard.subscription.keepQuotas", {
                      images: getPlanLimits(planInferieur).images,
                      videos: getPlanLimits(planInferieur).videos,
                      signatures: getPlanLimits(planInferieur).ai_signatures,
                    })}
              </p>
            </Card>
            <p className="mt-3 text-center text-xs text-ink-muted">
              {t("dashboard.subscription.keepNote")}
            </p>
          </div>

          <div className="px-7 pb-7 pt-6">
            <Button
              fullWidth
              onClick={garderAvecPlanInferieur}
              disabled={retentionLoading}
           >
              {retentionLoading
                ? t("dashboard.subscription.changingPlan")
                : t("dashboard.subscription.keepCta", { plan: PLAN_LABELS[planInferieur] })}
            </Button>
            <button
              onClick={() => { setShowRetention(false); setShowCancelStep2(true); }}
              disabled={retentionLoading}
              className="mt-3 w-full text-center text-xs text-ink-muted transition hover:text-ink hover:underline disabled:opacity-40"
           >
              {t("dashboard.subscription.keepDecline")}
            </button>
          </div>
        </div>
      </div>
    )}

    {/* Cancel — Step 2 modal: feedback required */}
    {showCancelStep2 && (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        style={{ backdropFilter: "blur(4px)" }}
        onClick={() => setShowCancelStep2(false)}
     >
        <div
          className="w-full max-w-2xl rounded-card border border-line bg-surface p-8 shadow-2 space-y-5"
          onClick={(e) => e.stopPropagation()}
       >
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-ink">{t("dashboard.subscription.feedbackTitle")}</h2>
            <p className="text-sm text-ink-muted">
              {t("dashboard.subscription.feedbackDesc")}
            </p>
          </div>
          <div>
            <label className="block text-xs text-ink-muted mb-2">{t("dashboard.subscription.feedbackLabel")} <span className="text-danger">*</span></label>
            <Textarea
              value={cancelFeedback}
              onChange={(e) => setCancelFeedback(e.target.value)}
              placeholder={t("dashboard.subscription.feedbackPlaceholder")}
              rows={4}
              className="resize-none"
            />
          </div>
          <div className="flex gap-3">
            <Button
              onClick={() => setShowCancelStep2(false)}
              className="flex-1"
           >
              {t("dashboard.subscription.cancelButton")}
            </Button>
            <Button
              variant="danger"
              onClick={cancelSubscription}
              disabled={!cancelFeedback.trim() || cancelLoading}
              className="flex-1"
           >
              {cancelLoading ? t("dashboard.subscription.cancelling") : t("dashboard.subscription.confirmCancel")}
            </Button>
          </div>
        </div>
      </div>
    )}

    <UpgradePlanModal
      open={showPlanPicker}
      onClose={() => setShowPlanPicker(false)}
      currentPlan={plan ?? "free"}
      currentInterval={billingInterval}
    />
    </>
  );
}
