"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "@/lib/i18n/context";
import { Button } from "@/components/ui";

/**
 * Gentle "you're approaching your limit" modal — SAME design as LimitReachedModal,
 * but non-blocking. Shown after a duplication that pushes a free/starter/solo user
 * to >=80% (and <100%) of their monthly quota. Shows used / total / remaining.
 */
export default function QuotaWarningModal({
  open,
  plan,
  resource = "images",
  current,
  limit,
  onClose,
  onUpgrade,
}: {
  open: boolean;
  plan: "free" | "starter" | "solo";
  resource?: "images" | "videos";
  current: number;
  limit: number;
  onClose: () => void;
  onUpgrade: () => void;
}) {
  const { t } = useTranslation();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!open || !mounted) return null;

  const isVideo = resource === "videos";
  const dup = isVideo ? t("dashboard.limitModal.dupVideos") : t("dashboard.limitModal.dupImages");
  // Palier du dessus : Free et Starter → Solo, Solo → Pro.
  const cta = plan === "solo" ? t("dashboard.limitModal.upgradePro") : t("dashboard.limitModal.upgradeSolo");
  const remaining = Math.max(0, limit - current);
  const hint =
    plan === "solo" ? t("dashboard.quotaWarn.hintSolo") : t("dashboard.quotaWarn.hintFree");
  const body = t("dashboard.quotaWarn.body", { current, limit, dup, remaining, hint });

  const content = (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-card border border-line bg-surface px-9 py-8 text-center shadow-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Gauge icon — gentle heads-up */}
        <div
          className="mx-auto mb-5 h-14 w-14 rounded-card flex items-center justify-center border border-primary/30 bg-primary/10 text-primary"
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="M12 2a10 10 0 1 0 10 10" />
            <path d="M12 7v5l3 2" />
          </svg>
        </div>

        <h2 className="text-2xl font-bold text-ink">{t("dashboard.quotaWarn.title")}</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted max-w-md mx-auto">{body}</p>

        <div className="mt-8 flex gap-3">
          <Button variant="secondary" fullWidth className="flex-1" onClick={onClose}>
            {t("dashboard.quotaWarn.continue")}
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
