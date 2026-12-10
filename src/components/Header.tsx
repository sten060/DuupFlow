"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { useLocalizedHref } from "@/lib/i18n/href";
import { Brand } from "@/components/landing/shell";
import { Button } from "@/components/ui";

function NavLink({ href, label, onClick, light }: { href: string; label: string; onClick?: () => void; light?: boolean }) {
  const pathname = usePathname();
  const active = pathname === href;

  return (
    <a
      href={href}
      onClick={onClick}
      className={[
        "px-3 py-2 rounded-control text-sm font-medium uppercase tracking-[0.08em] transition",
        light
          ? (active ? "text-ink" : "text-ink-muted hover:text-ink")
          : (active ? "text-white" : "text-white/55 hover:text-white/90"),
      ].join(" ")}
      style={active && !light ? { textShadow: "0 0 12px rgb(var(--ds-primary-rgb) / 0.7), 0 0 30px rgb(var(--ds-primary-rgb) / 0.3)" } : undefined}
    >
      {label}
    </a>
  );
}

export default function Header() {
  const { t } = useTranslation();
  const lh = useLocalizedHref();
  const [menuOpen, setMenuOpen] = useState(false);
  const light = true; // site en thème clair (design system)

  return (
    <>
      <header className="fixed left-0 right-0 top-0 z-50 backdrop-blur-md"
        style={light
          ? { background: "rgb(var(--ds-bg-rgb) / 0.72)" }
          : { background: "transparent" }}>
        <div
          className="flex items-center justify-between px-4 sm:px-8 py-2 sm:py-2.5"
          style={{ maxWidth: "1440px", margin: "0 auto" }}
        >
          {/* Logo + brand + nav — grouped on the left so the links sit close to the brand */}
          <div className="flex items-center gap-6 xl:gap-9">
            <Link href={lh("/")} className="shrink-0 flex items-center gap-1.5 sm:gap-2">
              <Image src="/logo-mark.png" alt="DuupFlow" width={64} height={64} priority className="h-10 w-10 sm:h-14 sm:w-14 object-contain" />
              <Brand className={`text-xl sm:text-3xl font-bold tracking-tight ${light ? "text-ink" : "text-white"}`} />
            </Link>

            {/* Nav — desktop only */}
            <nav className="hidden xl:flex items-center gap-1">
              <NavLink href={lh("/#features")} label={t("nav.fonctionnalites")} light={light} />
              <NavLink href={lh("/pricing")} label={t("nav.tarifs")} light={light} />
              <NavLink href={lh("/#faq")} label={t("nav.faq")} light={light} />
            </nav>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Sign in — desktop */}
            <Link
              href={lh("/login")}
              className={`hidden xl:inline-flex items-center whitespace-nowrap px-3 py-2 text-sm transition ${light ? "text-ink-muted hover:text-ink" : "text-white/70 hover:text-white"}`}
            >
              {t("nav.seConnecter")}
            </Link>

            {/* Try — colored glow pill, desktop */}
            <Button variant="primary" href="/pricing" className="hidden xl:inline-flex">
              {t("nav.essayer")}
            </Button>

            {/* Hamburger — mobile/tablet only */}
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className={`xl:hidden flex flex-col items-center justify-center gap-1.5 w-10 h-10 rounded-control border ${light ? "border-line bg-subtle" : "border-white/15 bg-white/[0.05]"}`}
              aria-label={t("nav.menuLabel")}
            >
              <span className={`block w-4 h-0.5 transition-all ${light ? "bg-ink" : "bg-white/70"} ${menuOpen ? "rotate-45 translate-y-1" : ""}`} />
              <span className={`block w-4 h-0.5 transition-all ${light ? "bg-ink" : "bg-white/70"} ${menuOpen ? "opacity-0" : ""}`} />
              <span className={`block w-4 h-0.5 transition-all ${light ? "bg-ink" : "bg-white/70"} ${menuOpen ? "-rotate-45 -translate-y-1" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile sidebar overlay */}
      {menuOpen && (
        <div className="xl:hidden fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
      )}

      {/* Mobile sidebar — slides from right */}
      <div
        className={`xl:hidden fixed top-0 right-0 bottom-0 z-[80] w-[72%] max-w-[300px] flex flex-col border-l border-line bg-surface px-6 py-8 shadow-2 transition-transform duration-300 ease-out ${menuOpen ? "translate-x-0" : "translate-x-full"}`}
      >
        <Button variant="secondary" iconOnly onClick={() => setMenuOpen(false)} className="self-end mb-8" aria-label={t("nav.closeLabel")}>
          <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M6 18L18 6M6 6l12 12" /></svg>
        </Button>
        <nav className="flex flex-col gap-1">
          <NavLink href={lh("/#features")} label={t("nav.fonctionnalites")} onClick={() => setMenuOpen(false)} light />
          <NavLink href={lh("/pricing")} label={t("nav.tarifs")} onClick={() => setMenuOpen(false)} light />
          <NavLink href={lh("/#faq")} label={t("nav.faq")} onClick={() => setMenuOpen(false)} light />
        </nav>
        <div className="mt-auto pt-6 flex flex-col gap-3">
          <Link
            href={lh("/login")}
            onClick={() => setMenuOpen(false)}
            className="block text-center px-5 py-2 text-sm text-ink-muted hover:text-ink transition"
          >
            {t("nav.seConnecter")}
          </Link>
          <Button variant="primary" fullWidth href="/pricing" onClick={() => setMenuOpen(false)}>
            {t("nav.essayer")}
          </Button>
        </div>
      </div>
    </>
  );
}
