"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * Friendly "limit reached" modal for IMAGE duplication.
 *   • Free    → propose Solo
 *   • Starter → propose Solo
 *   • Solo    → propose Pro
 * The primary CTA calls onUpgrade (opens the usual plan picker); "Quitter"
 * just closes and lets the user resume. Centred, light blurred backdrop.
 *
 * Rendered through a portal on document.body so the fixed backdrop covers the
 * whole viewport (otherwise a transformed/scrolled ancestor clips it).
 *
 * Copy is hardcoded FR to match its sibling UpgradePlanModal ("Choisis ton
 * plan"). When we tackle videos we'll generalise the resource label.
 */
export default function LimitReachedModal({
  open,
  plan,
  resource = "images",
  onClose,
  onUpgrade,
}: {
  open: boolean;
  plan: "free" | "starter" | "solo";
  resource?: "images" | "videos";
  onClose: () => void;
  onUpgrade: () => void;
}) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;

  const isVideo = resource === "videos";
  const dup = isVideo ? t("dashboard.limitModal.dupVideos") : t("dashboard.limitModal.dupImages");
  // Le palier du dessus : Free et Starter montent vers Solo, Solo vers Pro.
  const cta = plan === "solo" ? t("dashboard.limitModal.upgradePro") : t("dashboard.limitModal.upgradeSolo");
  const body =
    plan === "free"
      ? t("dashboard.limitModal.bodyFree", { dup })
      : plan === "starter"
        ? t("dashboard.limitModal.bodyStarter", { dup })
        : t("dashboard.limitModal.bodySolo", { dup });

  const content = (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-card border border-line bg-surface px-9 py-8 text-center shadow-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Icon — duplication module (image or video) */}
        <div
          className="mx-auto mb-5 h-14 w-14 rounded-card flex items-center justify-center border border-primary/30 bg-primary/10 text-primary"
        >
          {isVideo ? (
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7">
              <rect x="2" y="5" width="14" height="14" rx="2" />
              <path d="M16 9l5-3v12l-5-3V9z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7">
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <polyline points="21 15 16 10 5 21" />
            </svg>
          )}
        </div>

        <h2 className="text-2xl font-bold text-ink">
          {t("dashboard.limitModal.title")}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted max-w-md mx-auto">
          {body}
        </p>

        <div className="mt-8 flex gap-3">
          <Button variant="secondary" fullWidth className="flex-1" onClick={onClose}>
            {t("dashboard.limitModal.quit")}
          </Button>
          <Button variant="special" fullWidth className="flex-1" onClick={onUpgrade}>
            {cta}
          </Button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
