"use client";

/**
 * Annonce « Fast Edit est là » — une seule fois par compte, dès que le module
 * est lancé (par défaut ; coupe-circuit FAST_EDIT_PUBLIC=0, voir lib/fast-edit/access + lib/launch).
 *
 * Deux publics, un seul popup :
 *   • Pro / Agence (canUse) → « Essayer Fast Edit » ;
 *   • autres plans          → « Passer au Pro » (+ lien vers la doc).
 *
 * « Vue » est enregistré à la FERMETURE (profiles.onboarding_progress), comme
 * ClaudeBuiltinAnnounceModal : enregistrer à l'affichage relançait le layout
 * et retirait le popup dans la seconde.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";
import { Badge, Button } from "@/components/ui";
import { markOnboardingSeen } from "./actions/onboarding";
import { ANNONCE_FAST_EDIT } from "@/lib/launch";
import { startFastEditOnboarding } from "./onboarding/fastEditOnboarding";
import { FastEditBeforeAfter, FastEditSteps } from "./fast-edit/FastEditPitch";

export default function FastEditAnnounceModal({ canUse }: { canUse: boolean }) {
  const { t, locale } = useTranslation();
  const lang = locale === "fr" ? "fr" : "en";
  const [mounted, setMounted] = useState(true);
  const [shown, setShown] = useState(false);
  const marked = useRef(false);

  useEffect(() => {
    // setTimeout plutôt que requestAnimationFrame : rAF est suspendu tant que
    // l'onglet est en arrière-plan → le popup restait monté mais invisible.
    const id = setTimeout(() => setShown(true), 30);
    return () => clearTimeout(id);
  }, []);

  const close = () => {
    if (!marked.current) {
      marked.current = true;
      void markOnboardingSeen(ANNONCE_FAST_EDIT).catch(() => {});
    }
    setShown(false);
    setTimeout(() => setMounted(false), 220);
  };

  if (!mounted) return null;

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div
        className={`absolute inset-0 bg-ink/50 backdrop-blur-sm transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}
        onClick={close}
      />

      <div
        className={`relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-card border border-line bg-surface shadow-2 transition-all duration-200 ${shown ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
      >
        {/* Halo de marque */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-60"
          style={{ background: "radial-gradient(640px 240px at 50% -40px, rgb(var(--ds-primary-rgb) / 0.18), transparent 70%)" }}
        />

        <div className="absolute right-4 top-4 z-10">
          <Button variant="secondary" iconOnly onClick={close} aria-label={t("dashboard.fastEditAnnounce.later")}>
            ✕
          </Button>
        </div>

        <div className="relative px-6 pb-9 pt-10 sm:px-12">
          <div className="text-center">
            <div className="flex items-center justify-center gap-2">
              <Badge variant="accent">⚡️ {t("dashboard.fastEditAnnounce.badge")}</Badge>
              <Badge variant="neutral">{t("dashboard.fastEditAnnounce.plans")}</Badge>
            </div>
            <h2 className="mx-auto mt-4 max-w-xl text-3xl font-bold tracking-tight text-ink">
              {t("dashboard.fastEditAnnounce.title")}
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-base leading-relaxed text-ink-muted">
              {t("dashboard.fastEditAnnounce.lead")}
            </p>
          </div>

          {/* Le principe en une image : avant → après */}
          <div className="mx-auto mt-7 max-w-2xl rounded-card border border-line bg-canvas p-4 sm:p-5">
            <FastEditBeforeAfter />
          </div>

          {/* Comment ça marche, en 3 gestes */}
          <div className="mt-6">
            <FastEditSteps />
          </div>

          {/* La valeur, en une phrase concrète */}
          <p className="mx-auto mt-6 max-w-xl rounded-control bg-success/10 px-4 py-3 text-center text-sm font-semibold text-ink">
            {t("dashboard.fastEditAnnounce.value")}
          </p>

          {!canUse && (
            <p className="mx-auto mt-5 max-w-xl text-center text-sm text-ink-muted">{t("dashboard.fastEditAnnounce.notIncluded")}</p>
          )}

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
            {canUse ? (
              <Button href="/dashboard/fast-edit" onClick={() => { startFastEditOnboarding(); close(); }}>
                {t("dashboard.fastEditAnnounce.cta")}
              </Button>
            ) : (
              <Button variant="special" href="/dashboard/abonnement?upgrade=1" onClick={close}>
                {t("dashboard.fastEditAnnounce.ctaUpgrade")}
              </Button>
            )}
            <Button variant="secondary" href={publicPath(lang, "/docs/fast-edit")} external onClick={close}>
              {t("dashboard.fastEditAnnounce.docs")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
