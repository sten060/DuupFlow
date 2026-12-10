"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * Blocking modal shown to users whose Stripe payment is in `past_due`
 * (set by the webhook via `pauseUserForOverduePayment`).
 *
 * Behavior:
 *  • Auto-mounts on every dashboard load while `payment_overdue = true`.
 *  • The X button closes it for the current session only — re-mounts on
 *    the next page navigation.
 *  • Primary CTA « Payer maintenant » charges the unpaid invoice right away
 *    (/api/stripe/pay-overdue). If the card is declined or needs 3-D Secure,
 *    the user lands on Stripe's hosted invoice page to pay with another card.
 *  • Secondary CTA opens the Stripe Customer Portal to update the card
 *    (Stripe then retries on its own schedule).
 *  • On success the flag is cleared server-side and the page reloads.
 */
export default function PaymentOverdueModal({
  since,
  pausedPlan,
}: {
  /** ISO timestamp of the first failure, for display only. */
  since: string | null;
  /** Plan the user is paused from (Solo or Pro). */
  pausedPlan: string | null;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [paidOk, setPaidOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open) return null;

  async function openPortal() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flow: "payment" }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setErr(data?.error ?? t("dashboard.paymentOverdue.networkError"));
    } catch {
      setErr(t("dashboard.paymentOverdue.networkError"));
    } finally {
      setBusy(false);
    }
  }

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
        // Card declined / 3DS needed → Stripe's hosted invoice page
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
    ? new Date(since).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;

  const planLabel = pausedPlan === "agency" ? t("dashboard.plans.agencyLabel") : pausedPlan === "pro" ? "Pro" : pausedPlan === "solo" ? "Solo" : pausedPlan === "starter" ? "Starter" : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
    >
      <div
        className="w-full max-w-xl rounded-card border border-danger/40 bg-surface p-7 relative shadow-2"
      >
        <div className="absolute top-3 right-3">
          <Button variant="secondary" iconOnly onClick={() => setOpen(false)} aria-label="Fermer">
            ×
          </Button>
        </div>

        <div
          className="mx-auto mb-5 h-14 w-14 rounded-card flex items-center justify-center border border-danger/35 bg-danger/10"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-danger"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="2" y="6" width="20" height="12" rx="2" />
            <path d="M2 10h20M6 14h4" />
            <path d="M18 14l4 4M22 14l-4 4" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-ink text-center mb-2 tracking-tight">
          {t("dashboard.paymentOverdue.title")}
        </h2>

        <p className="text-sm text-ink-muted text-center leading-relaxed mb-5">
          {planLabel
            ? t("dashboard.paymentOverdue.bodyWithPlan", { plan: planLabel })
            : t("dashboard.paymentOverdue.body")}
        </p>

        {sinceLabel && (
          <p className="text-xs text-ink-muted text-center mb-5">
            {t("dashboard.paymentOverdue.since", { date: sinceLabel })}
          </p>
        )}

        <div className="rounded-card border border-danger/20 bg-danger/5 px-4 py-3 mb-5">
          <p className="text-xs text-danger leading-relaxed">
            {t("dashboard.paymentOverdue.notice")}
          </p>
        </div>

        {err && (
          <div className="mb-3 rounded-control border border-danger/30 bg-danger/[0.08] px-3 py-2 text-xs text-danger">
            {err}
          </div>
        )}

        {paidOk && (
          <div className="mb-3 rounded-control border border-success/30 bg-success/[0.08] px-3 py-2 text-xs text-success">
            {t("dashboard.paymentOverdue.paidOk")}
          </div>
        )}

        <Button
          variant="special"
          fullWidth
          onClick={payNow}
          disabled={busy || paidOk}
          loading={paying}
        >
          {paying
            ? t("dashboard.paymentOverdue.paying")
            : t("dashboard.paymentOverdue.payNow")}
        </Button>

        <Button
          variant="secondary"
          fullWidth
          onClick={openPortal}
          disabled={paying || paidOk}
          loading={busy}
          className="mt-2"
        >
          {busy
            ? t("dashboard.paymentOverdue.opening")
            : t("dashboard.paymentOverdue.cta")}
        </Button>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-full mt-2 py-2.5 text-xs font-medium text-ink-muted hover:text-ink transition"
        >
          {t("dashboard.paymentOverdue.dismiss")}
        </button>
      </div>
    </div>
  );
}
