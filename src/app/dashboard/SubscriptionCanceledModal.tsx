"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * One-shot popup shown after a subscription is fully canceled (Stripe
 * `customer.subscription.deleted` → markUserChurned sets
 * `cancellation_notice_pending = true`).
 *
 * Behavior:
 *  • Mounts only while the flag is true (read server-side in the layout).
 *  • Consumes the flag on first render (POST /api/account/ack-cancellation),
 *    so it appears exactly ONCE — never again on later loads/navigations.
 *  • CTA routes to the plans page so the user can re-subscribe. The dismiss
 *    button simply closes it (they stay on Free).
 */
export default function SubscriptionCanceledModal() {
  const { t } = useTranslation();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const acked = useRef(false);

  // Consume the flag as soon as the popup is shown. Fire-and-forget: even if
  // this fails the UX is only "shows once more next time", never a hard error.
  useEffect(() => {
    if (acked.current) return;
    acked.current = true;
    fetch("/api/account/ack-cancellation", { method: "POST" }).catch(() => {});
  }, []);

  if (!open) return null;

  function goToPlans() {
    setOpen(false);
    router.push("/dashboard/abonnement");
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
    >
      <div
        className="w-full max-w-xl rounded-card border border-line bg-surface p-7 relative shadow-2"
      >
        <div className="absolute top-3 right-3">
          <Button variant="secondary" iconOnly onClick={() => setOpen(false)} aria-label="Fermer">
            ×
          </Button>
        </div>

        <div
          className="mx-auto mb-5 h-14 w-14 rounded-card flex items-center justify-center border border-primary/30 bg-primary/10"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-7 w-7 text-primary"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M9 12h6" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-ink text-center mb-2 tracking-tight">
          {t("dashboard.subscriptionCanceled.title")}
        </h2>

        <p className="text-sm text-ink-muted text-center leading-relaxed mb-5">
          {t("dashboard.subscriptionCanceled.body")}
        </p>

        <div className="rounded-card border border-primary/20 bg-primary/5 px-4 py-3 mb-5">
          <p className="text-xs text-ink-muted leading-relaxed">
            {t("dashboard.subscriptionCanceled.notice")}
          </p>
        </div>

        <Button variant="special" fullWidth onClick={goToPlans}>
          {t("dashboard.subscriptionCanceled.cta")}
        </Button>

        <button
          type="button"
          onClick={() => setOpen(false)}
          className="w-full mt-2 py-2.5 text-xs font-medium text-ink-muted hover:text-ink transition"
        >
          {t("dashboard.subscriptionCanceled.dismiss")}
        </button>
      </div>
    </div>
  );
}
