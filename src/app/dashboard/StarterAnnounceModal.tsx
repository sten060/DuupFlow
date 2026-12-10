"use client";

import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button } from "@/components/ui";

/** CTA destination: the subscription page, which auto-opens the 3-plan picker
 *  (?upgrade=1) for a Free user. */
export const STARTER_DEST = "/dashboard/abonnement?upgrade=1";

/** localStorage guard key — also read by DashboardHome to avoid re-showing.
 *  Purely client-side (no DB migration): the pop-up shows once per browser. */
export const STARTER_SEEN_KEY = "duupflow_starter_announce_seen";

/**
 * One-shot "Starter plan is available" pop-up — shown to FREE users only.
 *
 * Strict close: the overlay has no click handler; the only ways out are the X
 * or the CTA, both of which persist the "seen" flag so it never re-opens. The
 * CTA hard-navigates (location.assign) after persisting so the redirect can't be
 * cancelled by a same-click React state update.
 */
export default function StarterAnnounceModal({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation();

  const persist = () => {
    try { localStorage.setItem(STARTER_SEEN_KEY, "1"); } catch {}
  };

  const closeViaX = () => {
    persist();
    onDone();
  };

  const goToPlans = () => {
    persist();
    window.location.assign(STARTER_DEST);
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
    >
      {/* Overlay intentionally has NO onClick → clicking outside does nothing. */}
      <div
        className="relative w-full max-w-xl overflow-hidden rounded-card border border-line bg-surface shadow-2"
      >
        {/* soft gradient glow at the top */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-40"
          style={{ background: "radial-gradient(ellipse 70% 100% at 50% 0%, rgb(var(--ds-accent-rgb) / 0.18), transparent 70%)" }}
        />

        <div className="absolute right-3 top-3 z-10">
          <Button variant="secondary" iconOnly onClick={closeViaX} aria-label={t("dashboard.videosCommon.close")}>
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </Button>
        </div>

        <div className="relative p-8">
          {/* Icon + pill */}
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-control bg-accent text-white shadow-1">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />
              </svg>
            </div>
            <Badge variant="accent">
              {t("dashboard.starterAnnounce.pill")}
            </Badge>
          </div>

          <h2 className="text-3xl font-bold text-ink">
            {t("dashboard.starterAnnounce.title")}
          </h2>

          <p className="mt-3.5 text-base font-normal leading-relaxed text-ink-muted">
            {t("dashboard.starterAnnounce.lead")}
          </p>

          <ul className="mt-6 space-y-2.5">
            {[
              t("dashboard.starterAnnounce.bullet1"),
              t("dashboard.starterAnnounce.bullet2"),
              t("dashboard.starterAnnounce.bullet3"),
            ].map((b, i) => (
              <li key={i} className="flex items-start gap-3 text-sm text-ink-muted">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  ✓
                </span>
                <span className="font-normal">{b}</span>
              </li>
            ))}
          </ul>

          <Button variant="special" fullWidth onClick={goToPlans} className="mt-7">
            {t("dashboard.starterAnnounce.cta")}
          </Button>
        </div>
      </div>
    </div>
  );
}
