"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslation } from "@/lib/i18n/context";
import LanguageSwitch from "@/components/LanguageSwitch";
import { TIKTOK_GUIDE } from "./content";

export default function TikTokGuideClient() {
  const { t, locale } = useTranslation();
  const [active, setActive] = useState<string>(TIKTOK_GUIDE[0]?.id ?? "");

  // Scroll-spy: highlight the chapter whose section sits near the top of the viewport.
  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive((visible[0].target as HTMLElement).id);
      },
      { rootMargin: "-15% 0px -75% 0px", threshold: 0 },
    );
    TIKTOK_GUIDE.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  const go = (id: string) =>
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <main className="relative p-6">
      <div
        className="fixed top-0 left-56 right-0 h-[500px] pointer-events-none"
        style={{
          background:
            "radial-gradient(800px 400px at 50% -100px, rgb(var(--ds-primary-rgb) / .08), transparent 70%)",
        }}
      />

      <style>{`
        .guide-prose h3{font-size:18px;font-weight:700;color:var(--ds-ink);margin:1.8rem 0 .55rem}
        .guide-prose p{color:var(--ds-ink-muted);line-height:1.75;margin:.6rem 0}
        .guide-prose ul,.guide-prose ol{color:var(--ds-ink-muted);line-height:1.75;margin:.6rem 0 .6rem 1.25rem}
        .guide-prose ul{list-style:disc}
        .guide-prose ol{list-style:decimal}
        .guide-prose li{margin:.3rem 0}
        .guide-prose strong{color:var(--ds-ink);font-weight:600}
      `}</style>

      <div className="relative mx-auto flex max-w-5xl gap-10">
        {/* Article */}
        <article className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-4">
            <Link
              href="/dashboard/videos/advanced"
              className="text-sm text-ink-muted transition hover:text-ink"
            >
              ← {t("dashboard.tiktokGuide.back")}
            </Link>
            <LanguageSwitch />
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink md:text-4xl">
            {t("dashboard.tiktokGuide.title")}
          </h1>
          <p className="mt-2 max-w-2xl text-ink-muted">{t("dashboard.tiktokGuide.subtitle")}</p>

          <div className="mt-12 space-y-16">
            {TIKTOK_GUIDE.map((c) => (
              <section key={c.id} id={c.id} className="scroll-mt-24">
                <div className="font-mono text-sm font-semibold tracking-[0.25em] text-primary">
                  {c.num}
                </div>
                <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-ink md:text-3xl">
                  {c.title[locale]}
                </h2>
                <p className="mt-1.5 text-ink-muted">{c.lead[locale]}</p>
                <div className="guide-prose mt-4">{c.body[locale]}</div>
              </section>
            ))}
          </div>
        </article>

        {/* Sticky table of contents */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <div className="sticky top-8">
            <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {t("dashboard.tiktokGuide.toc")}
            </div>
            <ul className="space-y-1">
              {TIKTOK_GUIDE.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => go(c.id)}
                    className={`flex w-full items-baseline gap-2 rounded-field border-l-2 px-3 py-1.5 text-left text-sm transition ${
                      active === c.id
                        ? "border-primary bg-primary/10 text-ink"
                        : "border-transparent text-ink-muted hover:text-ink"
                    }`}
                  >
                    <span className="font-mono text-xs text-primary/80">{c.num}</span>
                    <span>{c.title[locale]}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </main>
  );
}
