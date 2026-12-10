"use client";

// Shared right-hand branding panel used by the register + onboarding screens
// so both stay visually identical. Slightly rounded-field/bordered "floating" card
// (hidden below lg).

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "@/lib/i18n/context";

/* collapsed : le panneau glisse hors de l'écran par la droite (écran d'analyse
   de l'onboarding) puis revient.
   Le contenu reste dans le flux normal (il fait grandir la page sur les petits
   écrans, rien n'est coupé). Pendant le glissement seulement, sa largeur est
   figée à sa valeur mesurée, pour que le texte ne se recompose pas pendant que
   la colonne se referme ; elle se libère à la fin du retour. */
export default function AuthBrandPanel({ collapsed = false }: { collapsed?: boolean }) {
  const { t } = useTranslation();
  const cardRef = useRef<HTMLDivElement>(null);
  const [frozenWidth, setFrozenWidth] = useState<number | null>(null);

  // Au moment où le panneau commence à se refermer, la colonne a encore sa
  // largeur d'origine : on la mesure avant que l'animation ne la réduise.
  useLayoutEffect(() => {
    if (collapsed && cardRef.current) setFrozenWidth(cardRef.current.offsetWidth);
  }, [collapsed]);

  const FEATURES = [
    { icon: "∞", title: t("register.feature1Title"), desc: t("register.feature1Desc") },
    { icon: "\u{1F6E1}️", title: t("register.feature2Title"), desc: t("register.feature2Desc") },
    { icon: "⚡", title: t("register.feature3Title"), desc: t("register.feature3Desc") },
  ];

  return (
    <div
      aria-hidden={collapsed || undefined}
      onTransitionEnd={(e) => {
        // Fin du retour : la largeur redevient libre (suit la fenêtre).
        if (e.target === e.currentTarget && e.propertyName === "max-width" && !collapsed) setFrozenWidth(null);
      }}
      className={`relative hidden flex-1 justify-end overflow-hidden transition-[max-width,opacity] duration-700 ease-in-out lg:flex ${collapsed ? "max-w-0 opacity-0" : "max-w-[100vw] opacity-100"}`}
    >
    <div
      ref={cardRef}
      style={frozenWidth != null ? { width: frozenWidth, flex: "none" } : undefined}
      className={`relative m-4 flex min-w-0 flex-1 flex-col justify-between overflow-hidden rounded-card border border-line bg-primary p-12 shadow-1 transition-transform duration-700 ease-in-out ${collapsed ? "translate-x-[110%]" : "translate-x-0"}`}
    >
      {/* Grid texture */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.06) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
        }}
      />
      {/* Glow */}
      <div
        className="absolute top-0 right-0 w-[600px] h-[400px] pointer-events-none"
        style={{ background: "radial-gradient(ellipse at top right, rgba(255,255,255,0.20) 0%, transparent 70%)" }}
      />
      <div
        className="absolute bottom-0 left-0 w-[400px] h-[300px] pointer-events-none"
        style={{ background: "radial-gradient(ellipse at bottom left, rgb(var(--ds-accent-rgb) / 0.45) 0%, transparent 70%)" }}
      />

      {/* Content */}
      <div className="relative z-10">
        <h2 className="text-4xl font-bold text-white leading-[1.1] mb-4">
          {t("register.panelTitle")}<br />{t("register.panelTitleLine2")}
        </h2>
        <p className="text-white/70 text-base max-w-sm">
          {t("register.panelSubtitle")}
        </p>
      </div>

      <div className="relative z-10 space-y-3">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="flex items-start gap-4 rounded-card border border-white/10 bg-white/5 p-4 backdrop-blur-sm"
          >
            <div
              className="h-10 w-10 rounded-control flex items-center justify-center text-lg shrink-0 border border-white/30 bg-white/20"
            >
              {f.icon}
            </div>
            <div>
              <p className="text-sm font-semibold text-white mb-0.5">{f.title}</p>
              <p className="text-xs text-white/70 leading-relaxed">{f.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Social proof */}
      <div className="relative z-10 flex items-center gap-3">
        <div className="flex -space-x-2">
          {/* Vignettes recadrées sur le visage, tirées des photos des avis de la landing. */}
          {[1, 2, 3, 4].map((n) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={n}
              src={`/avatars/user-${n}.jpg`}
              alt=""
              className="h-8 w-8 rounded-full border-2 border-primary object-cover"
            />
          ))}
        </div>
        <p className="text-xs text-white/70">
          {t("register.socialProof")}
        </p>
      </div>
    </div>
    </div>
  );
}
