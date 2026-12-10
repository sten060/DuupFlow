"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * Bandeau « paiement en retard » de la page Abonnement.
 * Rendu UNIQUEMENT quand profiles.payment_overdue = true (décidé par page.tsx) :
 * pas de retard → pas de bandeau, pas de bouton.
 * Même route que la fenêtre bloquante (/api/stripe/pay-overdue) : débit
 * immédiat de la facture en attente, sinon page de paiement Stripe.
 */
export default function PayOverdueBanner({
  since,
  pausedPlan,
}: {
  since: string | null;
  pausedPlan: string | null;
}) {
  const { t, locale } = useTranslation();
  const [paying, setPaying] = useState(false);
  const [paidOk, setPaidOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function payNow() {
    setPaying(true);
    setErr(null);
    try {
      const res = await fetch("/api/stripe/pay-overdue", { method: "POST" });
      const data = await res.json();
      if (res.ok && data.paid) {
        setPaidOk(true);
        setTimeout(() => window.location.reload(), 1500);
        return;
      }
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setErr(data?.error ?? t("dashboard.paymentOverdue.payFailed"));
    } catch {
      setErr(t("dashboard.paymentOverdue.networkError"));
    } finally {
      setPaying(false);
    }
  }

  const sinceLabel = since
    ? new Date(since).toLocaleDateString(locale === "fr" ? "fr-FR" : "en-US", {
        day: "numeric",
        month: "long",
      })
    : null;
  const planLabel =
    pausedPlan === "agency" ? t("dashboard.plans.agencyLabel")
    : pausedPlan === "pro" ? "Pro"
    : pausedPlan === "solo" ? "Solo"
    : pausedPlan === "starter" ? "Starter"
    : null;

  return (
    <div className="mb-6 rounded-card border border-danger/30 bg-danger/5 px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-danger">
          {paidOk ? t("dashboard.paymentOverdue.paidOk") : t("dashboard.paymentOverdue.bannerTitle")}
        </p>
        {!paidOk && (
          <p className="text-xs text-ink-muted mt-0.5">
            {planLabel
              ? t("dashboard.paymentOverdue.bannerBodyWithPlan", { plan: planLabel })
              : t("dashboard.paymentOverdue.bannerBody")}
            {sinceLabel && ` · ${t("dashboard.paymentOverdue.since", { date: sinceLabel })}`}
          </p>
        )}
        {err && <p className="text-xs text-danger mt-1">{err}</p>}
      </div>
      <Button
        onClick={payNow}
        disabled={paying || paidOk}
        loading={paying}
        className="shrink-0"
      >
        {paying ? t("dashboard.paymentOverdue.paying") : t("dashboard.paymentOverdue.payNow")}
      </Button>
    </div>
  );
}
