"use client";

/**
 * Annonce « Claude intégré à l'Éditeur IA » — une seule fois par compte.
 *
 * Qui la voit : décidé côté serveur (layout) → comptes créés AVANT la mise en
 * ligne (CLAUDE_INTEGRE_DEPUIS) qui ne l'ont pas encore vue. Les nouveaux
 * inscrits la découvrent dans l'onboarding, pas besoin de l'annonce.
 *
 * « Vue » est enregistré à la FERMETURE (profiles.onboarding_progress), pas à
 * l'affichage : la server action déclenche un nouveau rendu du layout, qui
 * retirait le popup dans la seconde où il apparaissait. Une fois fermée, ni un
 * rechargement ni un autre appareil ne la remontre.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card } from "@/components/ui";
import { markOnboardingSeen } from "./actions/onboarding";
import { ANNONCE_CLAUDE_INTEGRE } from "@/lib/launch";

export default function ClaudeBuiltinAnnounceModal() {
  const { t } = useTranslation();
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
      void markOnboardingSeen(ANNONCE_CLAUDE_INTEGRE).catch(() => {});
    }
    setShown(false);
    setTimeout(() => setMounted(false), 220);
  };

  if (!mounted) return null;

  const points = [
    { ic: "⚡️", t: t("dashboard.claudeBuiltin.p1t"), d: t("dashboard.claudeBuiltin.p1d") },
    { ic: "💬", t: t("dashboard.claudeBuiltin.p2t"), d: t("dashboard.claudeBuiltin.p2d") },
    { ic: "🎁", t: t("dashboard.claudeBuiltin.p3t"), d: t("dashboard.claudeBuiltin.p3d") },
  ];

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div
        className={`absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`}
        onClick={close}
      />

      <div
        className={`relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-card border border-line bg-surface shadow-2 transition-all duration-200 ${shown ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
      >
        {/* Halo de marque */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-60"
          style={{ background: "radial-gradient(640px 240px at 50% -40px, rgb(var(--ds-accent-rgb) / 0.2), transparent 70%)" }}
        />

        <div className="absolute right-4 top-4 z-10">
          <Button variant="secondary" iconOnly onClick={close} aria-label={t("dashboard.claudeBuiltin.later")}>
            ✕
          </Button>
        </div>

        <div className="relative px-6 pb-9 pt-10 sm:px-12">
          <div className="text-center">
            <Badge variant="accent">
              ✨ {t("dashboard.claudeBuiltin.badge")}
            </Badge>

            <div className="mt-5 flex items-center justify-center gap-4">
              <span className="grid h-16 w-16 place-items-center rounded-card bg-white shadow-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/claude-color.svg" alt="Claude" className="h-9 w-9" />
              </span>
              <span className="text-3xl font-normal text-ink-muted">×</span>
              <span className="grid h-16 w-16 place-items-center rounded-card border border-line bg-canvas shadow-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo-mark.png" alt="DuupFlow" className="h-10 w-10 object-contain" />
              </span>
            </div>

            <h2 className="mt-5 text-3xl font-bold tracking-tight text-ink sm:text-3xl">
              {t("dashboard.claudeBuiltin.title")}
            </h2>
            <p className="mx-auto mt-2.5 max-w-xl text-base leading-relaxed text-ink-muted">
              {t("dashboard.claudeBuiltin.lead")}
            </p>
          </div>

          {/* Aperçu du chat : montre ce que ça change, en une image */}
          <div className="mx-auto mt-7 max-w-xl rounded-card border border-line bg-subtle p-4">
            <div className="flex justify-end">
              <div className="max-w-[80%] rounded-card rounded-br-field bg-surface px-4 py-2.5 text-sm text-ink shadow-1">
                {t("dashboard.claudeBuiltin.demoUser")}
              </div>
            </div>
            <div className="mt-3 flex items-start gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/claude-color.svg" alt="" className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="text-sm leading-relaxed text-ink">
                {t("dashboard.claudeBuiltin.demoClaude")}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[1, 2, 3].map((n) => (
                    <span
                      key={n}
                      className="inline-flex items-center gap-1.5 rounded-control border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-muted"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      {t("dashboard.claudeBuiltin.demoVariant", { n })}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {points.map((p) => (
              <Card key={p.t} variant="subtle" padding="sm">
                <span className="text-2xl">{p.ic}</span>
                <div className="mt-2 text-sm font-bold text-ink">{p.t}</div>
                <div className="mt-1 text-xs leading-snug text-ink-muted">{p.d}</div>
              </Card>
            ))}
          </div>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
            <Button
              href="/dashboard/ai-editor"
              onClick={close}
            >
              {t("dashboard.claudeBuiltin.cta")}
            </Button>
            <Button variant="secondary" onClick={close}>
              {t("dashboard.claudeBuiltin.later")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
