"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button } from "@/components/ui";
import { acknowledgeVariationAnnouncement } from "./actions/onboarding";

/**
 * One-shot launch announcement for the AI Variation module.
 *
 * Triggered exactly once per legacy user (those whose
 * `profile.variation_ia_announced_at` is NULL). Two slides:
 *   • Slide 1 — marketing pitch + bonus tokens announcement
 *   • Slide 2 — how it works + tokens primer (without revealing 1 token = 0.40€)
 *
 * On dismissal, calls the `acknowledgeVariationAnnouncement` server action
 * which credits the bonus tokens (3 for Solo, 5 otherwise) and sets
 * `variation_ia_announced_at = NOW()` so the modal never re-opens.
 */
export default function VariationAnnouncementModal({
  plan,
  onDone,
}: {
  /** User's effective plan — drives the bonus token amount in the copy. */
  plan: "free" | "starter" | "solo" | "pro" | "agency" | null;
  /** Called after the server action resolves (modal can close). */
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [slide, setSlide] = useState<0 | 1>(0);
  const [busy, setBusy] = useState(false);

  const isSolo = plan === "solo";
  const giftLine = isSolo
    ? t("dashboard.home.variationAnnounceGiftSolo")
    : t("dashboard.home.variationAnnounceGiftDefault");

  async function finish() {
    if (busy) return;
    setBusy(true);
    try {
      await acknowledgeVariationAnnouncement();
    } finally {
      onDone();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm"
    >
      <div
        className="w-full max-w-xl rounded-card border border-line bg-surface shadow-2 overflow-hidden"
      >
        {/* Progress dots */}
        <div className="flex items-center justify-center gap-1.5 pt-5">
          {[0, 1].map((i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all ${slide === i ? "bg-accent" : "bg-line-strong"}`}
              style={{ width: slide === i ? 22 : 6 }}
            />
          ))}
        </div>

        {slide === 0 && (
          <div className="p-8">
            <div className="flex items-center gap-2 mb-4">
              <Badge variant="accent">
                ✨ {t("dashboard.home.variationAnnouncePill")}
              </Badge>
            </div>

            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink mb-3 leading-tight">
              {t("dashboard.home.variationAnnounceTitleP1")}
            </h2>

            <p className="text-sm text-ink-muted leading-relaxed mb-6">
              {t("dashboard.home.variationAnnounceLeadP1")}
            </p>

            <p className="text-xs font-bold uppercase tracking-wider text-accent mb-3">
              {t("dashboard.home.variationAnnounceBulletsP1Heading")}
            </p>
            <ul className="space-y-2 mb-6">
              {[
                t("dashboard.home.variationAnnounceBulletP1a"),
                t("dashboard.home.variationAnnounceBulletP1b"),
                t("dashboard.home.variationAnnounceBulletP1c"),
                t("dashboard.home.variationAnnounceBulletP1d"),
              ].map((b, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-ink-muted">
                  <span className="text-accent mt-0.5">✓</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-card border border-accent/25 bg-accent/5 px-4 py-3 mb-6 flex items-start gap-3">
              <div className="h-9 w-9 rounded-control shrink-0 flex items-center justify-center border border-accent/30 bg-accent/15 text-lg">
                🎁
              </div>
              <p className="text-sm text-ink-muted leading-relaxed">
                {giftLine}
              </p>
            </div>

            <Button fullWidth onClick={() => setSlide(1)}>
              {t("dashboard.home.variationAnnounceNext")}
            </Button>
          </div>
        )}

        {slide === 1 && (
          <div className="p-8">
            <h2 className="text-2xl font-semibold tracking-tight text-ink mb-5 leading-tight">
              {t("dashboard.home.variationAnnounceTitleP2")}
            </h2>

            <ol className="space-y-3 mb-6">
              {[
                t("dashboard.home.variationAnnounceP2Step1"),
                t("dashboard.home.variationAnnounceP2Step2"),
                t("dashboard.home.variationAnnounceP2Step3"),
              ].map((step, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="h-6 w-6 rounded-full flex items-center justify-center border border-accent/30 bg-accent/15 text-xs font-bold text-accent shrink-0">
                    {i + 1}
                  </span>
                  <span className="text-sm text-ink-muted leading-relaxed pt-0.5">{step}</span>
                </li>
              ))}
            </ol>

            <div className="rounded-card border border-primary/20 bg-primary/5 p-4 mb-6">
              <h3 className="text-sm font-semibold text-ink mb-1.5 flex items-center gap-2">
                <span className="text-base">🪙</span>
                {t("dashboard.home.variationAnnounceTokensTitle")}
              </h3>
              <p className="text-sm text-ink-muted leading-relaxed">
                {t("dashboard.home.variationAnnounceTokensBody")}
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Button variant="secondary" onClick={() => setSlide(0)} disabled={busy}>
                {t("dashboard.home.variationAnnouncePrev")}
              </Button>

              <Button href="/dashboard/generate" onClick={finish} className="flex-1">
                {busy ? "…" : t("dashboard.home.variationAnnounceCta")}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
