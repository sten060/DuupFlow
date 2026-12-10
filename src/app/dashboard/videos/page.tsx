"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Toasts from "../Toasts";
import { Badge, cardClasses } from "@/components/ui";
import { useTranslation } from "@/lib/i18n/context";

export default function VideosHub() {
  const searchParams = useSearchParams();
  const ok = Boolean(searchParams?.get("ok"));
  const err = searchParams?.get("err") ? decodeURIComponent(searchParams.get("err")!) : undefined;
  const warn = searchParams?.get("warn") ? decodeURIComponent(searchParams.get("warn")!) : undefined;
  const { t } = useTranslation();

  return (
    <main className="flex h-full flex-col">
      <Toasts ok={ok} err={err} warn={warn} />

      <header className="px-6 pt-6 pb-5">
        <h1 className="text-3xl font-bold tracking-tight">{t("dashboard.videos.title")}</h1>
        <p className="text-sm text-ink-muted mt-1">{t("dashboard.videos.subtitle")}</p>
      </header>

      {/* Cartes arrondies, espacées (Card interactive) */}
      <section className="mx-3 mb-3 grid flex-1 grid-cols-1 grid-rows-3 gap-3 md:grid-cols-2 md:grid-rows-2">
        {/* Mode Simple — indigo */}
        <Link
          href="/dashboard/videos/simple"
          data-tour-id="video-mode-simple"
          className={cardClasses({ interactive: true, padding: "lg", className: "group relative flex flex-col justify-center overflow-hidden sm:p-10" })}
        >
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
               style={{ background: "radial-gradient(700px at 30% 30%, rgb(var(--ds-primary-rgb) / 0.08), transparent 70%)" }} />
          <div className="relative max-w-md">
            <span className="flex h-12 w-12 items-center justify-center rounded-control border border-primary/20 bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
            </span>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-ink">{t("dashboard.videos.simpleTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t("dashboard.videos.simpleDesc")}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary group-hover:gap-3 transition-all">
              <span>{t("dashboard.videos.simpleStart")}</span>
            </div>
          </div>
        </Link>

        {/* Mode Avancé — sky */}
        <Link
          href="/dashboard/videos/advanced"
          data-tour-id="video-mode-advanced"
          className={cardClasses({ interactive: true, padding: "lg", className: "group relative flex flex-col justify-center overflow-hidden sm:p-10" })}
        >
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
               style={{ background: "radial-gradient(700px at 30% 30%, rgb(var(--ds-primary-rgb) / 0.08), transparent 70%)" }} />
          <div className="relative max-w-md">
            <span className="flex h-12 w-12 items-center justify-center rounded-control border border-primary/20 bg-primary/10 text-primary">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />
              </svg>
            </span>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-ink">{t("dashboard.videos.advancedTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t("dashboard.videos.advancedDesc")}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary group-hover:gap-3 transition-all">
              <span>{t("dashboard.videos.advancedStart")}</span>
            </div>
          </div>
        </Link>

        {/* Duplication IA en 1 clic — pleine largeur, fuchsia. FERMÉE tant que le flag
            NEXT_PUBLIC_AI_AUTO_BETA n'est pas posé (feature en chantier) : la
            carte s'affiche « Bientôt disponible » et n'est pas cliquable ; la
            page /dashboard/videos/ai porte le même verrou pour l'URL directe. */}
        {process.env.NEXT_PUBLIC_AI_AUTO_BETA === "1" ? (
        <Link
          href="/dashboard/videos/ai"
          data-tour-id="video-mode-ai"
          className={cardClasses({ interactive: true, padding: "lg", className: "group md:col-span-2 relative flex flex-col justify-center overflow-hidden sm:p-10" })}
        >
          <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500"
               style={{ background: "radial-gradient(700px at 30% 30%, rgb(var(--ds-accent-rgb) / 0.08), transparent 70%)" }} />
          <Badge variant="accent" className="absolute right-5 top-5">
            ✨ BETA
          </Badge>
          <div className="relative max-w-xl">
            <span className="flex h-12 w-12 items-center justify-center rounded-control border border-accent/20 bg-accent/10 text-accent">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                <path d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6L12 2zm6 10l.9 2.5L21.5 15l-2.6.9L18 18.5l-.9-2.6L14.5 15l2.6-.5L18 12zM6 13l.8 2.2L9 16l-2.2.8L6 19l-.8-2.2L3 16l2.2-.8L6 13z" />
              </svg>
            </span>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-ink">{t("dashboard.videos.aiTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t("dashboard.videos.aiDesc")}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-accent group-hover:gap-3 transition-all">
              <span>{t("dashboard.videos.aiStart")}</span>
            </div>
          </div>
        </Link>
        ) : (
        <div
          data-tour-id="video-mode-ai-soon"
          aria-disabled
          className={cardClasses({ padding: "lg", className: "md:col-span-2 relative flex flex-col justify-center overflow-hidden sm:p-10 cursor-default select-none" })}
        >
          <Badge variant="accent" className="absolute right-5 top-5">
            ✨ {t("dashboard.videos.aiSoonBadge")}
          </Badge>
          <div className="relative max-w-xl opacity-75">
            <span className="flex h-12 w-12 items-center justify-center rounded-control border border-accent/20 bg-accent/10 text-accent">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor">
                <path d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6L12 2zm6 10l.9 2.5L21.5 15l-2.6.9L18 18.5l-.9-2.6L14.5 15l2.6-.5L18 12zM6 13l.8 2.2L9 16l-2.2.8L6 19l-.8-2.2L3 16l2.2-.8L6 13z" />
              </svg>
            </span>
            <h2 className="mt-5 text-xl font-bold tracking-tight text-ink">{t("dashboard.videos.aiTitle")}</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              {t("dashboard.videos.aiDesc")}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-ink-muted">
              <span>{t("dashboard.videos.aiSoonCta")}</span>
            </div>
          </div>
        </div>
        )}
      </section>
    </main>
  );
}
