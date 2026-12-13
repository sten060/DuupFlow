"use client";

/**
 * "Revoir la visite" — lets the user replay the overview or re-open any
 * module's coach on demand. Replaces the old Guide/Chapitres pickers.
 *
 * Picking the overview re-opens the welcome card; picking a module navigates
 * to it and forces its coach back open (see OnboardingProvider).
 */

import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { Button, cardClasses } from "@/components/ui";
import { REPLAYABLE_COACHES } from "./modules";
import { useOnboarding } from "./OnboardingProvider";
import { PARCOURS } from "./parcours";
import { startFastEditOnboarding } from "./fastEditOnboarding";

export default function ReplayMenu({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { replayOverview, replayModule, lancerParcours } = useOnboarding();
  const router = useRouter();

  // L'Éditeur IA n'a pas de coach : on rejoue son parcours guidé, à partir de
  // la première étape DANS le module (choix du Claude → référence → matière → chat).
  const replayEditor = () => {
    const depuis = PARCOURS.ai.findIndex((e) => e.route === "/dashboard/ai-editor");
    lancerParcours("ai", Math.max(0, depuis));
    router.push("/dashboard/ai-editor");
    onClose();
  };

  // Fast Edit : on rejoue l'intro du module, qui enchaîne son parcours guidé.
  const replayFastEdit = () => {
    startFastEditOnboarding();
    router.push("/dashboard/fast-edit");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
      style={{ backdropFilter: "blur(6px)" }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-card overflow-hidden border border-line bg-surface shadow-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-7 pt-6 pb-4 flex items-start justify-between">
          <div>
            <h2 className="text-xl font-semibold text-ink tracking-tight">
              {t("onb.replayTitle")}
            </h2>
            <p className="text-sm text-ink-muted mt-1">{t("onb.replaySubtitle")}</p>
          </div>
          <Button
            variant="secondary"
            iconOnly
            onClick={onClose}
            className="shrink-0"
            aria-label={t("common.close")}
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </Button>
        </div>

        <div className="px-7 pb-7 space-y-3">
          {/* Overview */}
          <button
            onClick={() => {
              replayOverview();
              onClose();
            }}
            className={cardClasses({ padding: "sm", interactive: true, className: "group w-full text-left flex items-center gap-3" })}
          >
            <div className="h-9 w-9 rounded-control flex items-center justify-center shrink-0 border border-primary/30 bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-ink">{t("onb.replayOverview")}</h3>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">{t("onb.replayOverviewDesc")}</p>
            </div>
            <span className="ml-auto text-sm opacity-0 group-hover:opacity-100 transition text-primary">→</span>
          </button>

          {/* Per-module */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {REPLAYABLE_COACHES.map((m) => (
              <button
                key={m.key}
                onClick={() => {
                  replayModule(m.key);
                  onClose();
                }}
                className={cardClasses({ padding: "sm", interactive: true, className: "group text-left" })}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="h-9 w-9 rounded-control flex items-center justify-center shrink-0"
                    style={{ background: m.accentBg, border: `1px solid ${m.accentBorder}`, color: m.accent }}
                  >
                    {m.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-ink">{t(`onb.modules.${m.i18n}.name`)}</h3>
                    <p className="text-xs text-ink-muted mt-1 leading-relaxed">{t(`onb.modules.${m.i18n}.tagline`)}</p>
                  </div>
                  <span className="text-sm opacity-0 group-hover:opacity-100 transition shrink-0 mt-1" style={{ color: m.accent }}>→</span>
                </div>
              </button>
            ))}
            <button
              onClick={replayEditor}
              className={cardClasses({ padding: "sm", interactive: true, className: "group text-left" })}
            >
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-control flex items-center justify-center shrink-0 bg-white border border-accent/30">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/claude-color.svg" alt="" className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-ink">{t("onb.replayAiEditor")}</h3>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">{t("onb.replayAiEditorDesc")}</p>
                </div>
                <span className="text-sm opacity-0 group-hover:opacity-100 transition shrink-0 mt-1 text-accent">→</span>
              </div>
            </button>
            <button
              onClick={replayFastEdit}
              className={cardClasses({ padding: "sm", interactive: true, className: "group text-left" })}
            >
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-control flex items-center justify-center shrink-0 border border-primary/30 bg-primary/10 text-primary">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-semibold text-ink">Fast Edit</h3>
                  <p className="text-xs text-ink-muted mt-1 leading-relaxed">{t("onb.replayFastEditDesc")}</p>
                </div>
                <span className="text-sm opacity-0 group-hover:opacity-100 transition shrink-0 mt-1 text-primary">→</span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
