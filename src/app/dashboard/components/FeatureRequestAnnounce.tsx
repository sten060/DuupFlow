"use client";

/**
 * Annonce de la case « Amélioration » — une seule fois par compte.
 *
 * 1. Popup d'explication → « J'ai compris ! »
 * 2. Comme l'onboarding : la case est entourée dans la sidebar, avec une bulle
 *    « c'est ici ». Sur mobile (sidebar repliée), l'étape 2 est sautée.
 *
 * Qui la voit : décidé côté serveur (layout). « Vue » est enregistrée à la FIN
 * (bulle fermée), pas avant : la server action re-rend le layout, qui retire
 * ce composant — l'enregistrer au « J'ai compris ! » tuait la bulle.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { markOnboardingSeen } from "../actions/onboarding";
import { ANNONCE_AMELIORATION } from "@/lib/launch";
import { getRect, placeNear, CARD_W, type Rect } from "../onboarding/spotlight";
import { OPEN_IDEA_EVENT } from "./FeatureRequestModal";
import { Badge, Button, Card } from "@/components/ui";

const TARGET = "sidebar-amelioration";

export default function FeatureRequestAnnounce() {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<"modal" | "spot" | "done">("modal");
  const [shown, setShown] = useState(false);
  const [rect, setRect] = useState<Rect | null>(null);
  const marked = useRef(false);

  useEffect(() => {
    const id = setTimeout(() => setShown(true), 30);
    return () => clearTimeout(id);
  }, []);

  // Étape 2 : suivre la position de la case (redimensionnement, scroll).
  useEffect(() => {
    if (phase !== "spot") return;
    const update = () => setRect(getRect([TARGET]));
    const first = getRect([TARGET]);
    if (!first) { setPhase("done"); return; } // sidebar non visible (mobile)
    setRect(first);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [phase]);

  useEffect(() => {
    if (phase !== "done" || marked.current) return;
    marked.current = true;
    void markOnboardingSeen(ANNONCE_AMELIORATION).catch(() => {});
  }, [phase]);

  function understood() {
    setShown(false);
    setTimeout(() => setPhase("spot"), 200);
  }

  if (phase === "done") return null;

  if (phase === "spot") {
    if (!rect) return null;
    const PAD = 6;
    const pos = placeNear(rect, "right");
    return (
      <>
        <div className="fixed inset-0 z-[98] bg-black/30" onClick={() => setPhase("done")} />
        <div
          className="pointer-events-none fixed z-[99] rounded-control"
          style={{
            top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            boxShadow: "0 0 0 2px var(--ds-primary), 0 0 0 6px rgb(var(--ds-primary-rgb) / 0.2), 0 0 28px rgb(var(--ds-primary-rgb) / 0.4)",
            background: "var(--ds-surface)",
          }}
        />
        {/* La case elle-même reste cliquable au-dessus du voile. */}
        <button
          type="button"
          aria-label={t("dashboard.featureAnnounce.spotTry")}
          onClick={() => { setPhase("done"); window.dispatchEvent(new Event(OPEN_IDEA_EVENT)); }}
          className="fixed z-[100] flex items-center gap-3 rounded-control px-3 text-sm font-medium text-ink"
          style={{ top: rect.top, left: rect.left, width: rect.width, height: rect.height }}
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 18h6" /><path d="M10 22h4" />
            <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
          </svg>
          {rect.width > 80 && <span>{t("dashboard.sidebar.amelioration")}</span>}
        </button>
        <div className="fixed z-[100]" style={{ top: pos.top, left: pos.left, width: CARD_W, maxWidth: "calc(100vw - 32px)" }}>
          <Card padding="none" className="p-5 shadow-2">
            <h3 className="mb-1.5 text-base font-semibold tracking-tight text-ink">{t("dashboard.featureAnnounce.spotTitle")}</h3>
            <p className="mb-4 text-sm leading-relaxed text-ink-muted">{t("dashboard.featureAnnounce.spotBody")}</p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setPhase("done")}>
                {t("dashboard.featureAnnounce.spotOk")}
              </Button>
              <Button
                className="flex-1"
                onClick={() => { setPhase("done"); window.dispatchEvent(new Event(OPEN_IDEA_EVENT)); }}
              >
                {t("dashboard.featureAnnounce.spotTry")}
              </Button>
            </div>
          </Card>
        </div>
      </>
    );
  }

  const points = [
    { ic: "✍️", t: t("dashboard.featureAnnounce.p1t"), d: t("dashboard.featureAnnounce.p1d") },
    { ic: "👀", t: t("dashboard.featureAnnounce.p2t"), d: t("dashboard.featureAnnounce.p2d") },
    { ic: "🚀", t: t("dashboard.featureAnnounce.p3t"), d: t("dashboard.featureAnnounce.p3d") },
  ];

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className={`absolute inset-0 bg-black/50 backdrop-blur-sm transition-opacity duration-200 ${shown ? "opacity-100" : "opacity-0"}`} />
      <div
        className={`relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-card border border-line bg-surface shadow-2 transition-all duration-200 ${shown ? "scale-100 opacity-100" : "scale-95 opacity-0"}`}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-60"
          style={{ background: "radial-gradient(640px 240px at 50% -40px, rgb(var(--ds-primary-rgb) / 0.2), transparent 70%)" }}
        />
        <div className="relative px-6 pb-9 pt-10 text-center sm:px-12">
          <Badge variant="accent">
            💡 {t("dashboard.featureAnnounce.badge")}
          </Badge>
          <div className="mx-auto mt-5 grid h-16 w-16 place-items-center rounded-card bg-primary/10 text-3xl">
            💡
          </div>
          <h2 className="mt-5 text-3xl font-bold tracking-tight text-ink sm:text-3xl">{t("dashboard.featureAnnounce.title")}</h2>
          <p className="mx-auto mt-2.5 max-w-xl text-base leading-relaxed text-ink-muted">{t("dashboard.featureAnnounce.lead")}</p>

          <div className="mt-7 grid gap-3 text-left sm:grid-cols-3">
            {points.map((p) => (
              <Card key={p.t} variant="subtle" padding="sm">
                <span className="text-2xl">{p.ic}</span>
                <div className="mt-2 text-sm font-bold text-ink">{p.t}</div>
                <div className="mt-1 text-xs leading-snug text-ink-muted">{p.d}</div>
              </Card>
            ))}
          </div>

          <Button onClick={understood} className="mt-8">
            {t("dashboard.featureAnnounce.cta")}
          </Button>
        </div>
      </div>
    </div>
  );
}
