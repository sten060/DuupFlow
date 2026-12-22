"use client";

/* ══════════════════════════════════════════════════════════════
 * DuupFlow — "chrome" partagé du branding clair (façon Lunera).
 * Nav, Footer, SmoothScroll, Label + tokens de marque.
 * Utilisé par la landing, le blog et la page contact (demo-request).
 * ══════════════════════════════════════════════════════════════ */

import Link from "@/components/LocaleLink";
import { useState, useEffect, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import LanguageSwitch from "@/components/LanguageSwitch";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

/* Locale courante ("en" à la racine, "fr" sous /fr). */
function useLocale(): "fr" | "en" {
  const params = useParams();
  const l = Array.isArray(params?.locale) ? params?.locale[0] : params?.locale;
  return l === "en" ? "en" : "fr";
}

/* ── Raccourcis vers les tokens du design system ──
   (valeurs dans src/styles/tokens.css — ne JAMAIS remettre de hex ici).
   Préférer les classes Tailwind (text-ink, bg-primary…) ; ces constantes ne
   servent qu'au style inline existant. */
export const BLUE = "var(--ds-primary)";
export const INK = "var(--ds-ink)";
export const GRAY = "var(--ds-ink-muted)";
export const CTA_GRAD = "var(--ds-gradient)";
/* Fond des cartes claires de la landing (features, comparatif…) */
export const CARD_BG = "var(--ds-subtle)";

/* Wordmark "DuupFlow" — "Flow" en dégradé de marque (comme la navbar).
   À utiliser partout où le nom apparaît en texte visible. */
/* mono : « Flow » prend la couleur du texte (sur fond bleu, le dégradé de
   marque devient invisible — c'est le cas dans le pied de page). */
export function Brand({ className, style, mono }: { className?: string; style?: CSSProperties; mono?: boolean }) {
  return (
    <span className={className} style={style}>
      Duup{mono ? "Flow" : <span className="bg-clip-text text-transparent" style={{ backgroundImage: CTA_GRAD }}>Flow</span>}
    </span>
  );
}

/* Mot ou groupe de mots clé d'un titre, en dégradé de marque (un seul par titre). */
export function GradText({ children }: { children: React.ReactNode }) {
  return <span className="bg-clip-text text-transparent" style={{ backgroundImage: CTA_GRAD }}>{children}</span>;
}

/* ── Nav : large en haut, se réduit en pilule au 1er scroll ── */
export function NavPill() {
  const en = useLocale() === "en";
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <div className="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:pt-5">
      <nav
        className={`mx-auto flex items-center justify-between gap-4 rounded-full bg-white/95 shadow-2 ring-1 ring-black/5 backdrop-blur transition-all duration-500 ease-out ${
          scrolled ? "py-3 pl-5 pr-3" : "py-3 pl-5 pr-3 sm:py-[1.15rem] sm:pl-8 sm:pr-4"
        }`}
        style={{ maxWidth: scrolled ? "54rem" : "62rem", width: "100%" }}
      >
        <Link href="/" className="flex shrink-0 items-center gap-2.5">
          <img src="/logo-mark.png" alt="" className={`object-contain transition-all duration-500 ${scrolled ? "h-7 w-7" : "h-8 w-8 sm:h-10 sm:w-10"}`} />
          <Brand className={`font-bold tracking-tight text-ink transition-all duration-500 ${scrolled ? "text-lg" : "text-xl sm:text-2xl"}`} />
        </Link>
        <div className={`hidden items-center text-ink transition-all duration-500 md:flex ${scrolled ? "gap-7 text-base" : "gap-9 text-lg"}`}>
          <Link href="/#features" className="hover:opacity-60 transition">{en ? "Features" : "Fonctionnalités"}</Link>
          <Link href="/pricing" className="hover:opacity-60 transition">{en ? "Pricing" : "Tarifs"}</Link>
          <Link href="/#faq" className="hover:opacity-60 transition">FAQ</Link>
          <Link href="/demo-request" className="hover:opacity-60 transition">Contact</Link>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <LanguageSwitch variant="light" compactOnMobile />
          <Button href="/login" variant="secondary" iconOnly aria-label={en ? "Log in" : "Se connecter"} className="hidden sm:inline-flex">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3" /></svg>
          </Button>
          {/* CTA de la nav : volontairement `primary` (présent sur tous les
              écrans) — le `special` est réservé au CTA principal de la page.
              Taille unique du design system. */}
          <Button href="/register" variant="primary">
            {en ? "Get started" : "Commencer"}
          </Button>
        </div>
      </nav>
    </div>
  );
}

/* ══ Échelle typographique des sections ══
   Un seul jeu de valeurs pour toute la landing : titres, chapôs et eyebrows.
   Toute section qui s'en écarte crée une incohérence visible. */
export const SECTION_TITLE = "text-3xl font-semibold text-ink";
/** @deprecated La taille vient désormais de la classe text-3xl (H2). Gardé vide pour compatibilité. */
export const SECTION_TITLE_STYLE = {} as const;
export const SECTION_LEAD = "text-base leading-relaxed text-ink-muted sm:text-lg";

/* ── Eyebrow de section ──
   C'est une pastille du design system (<Badge variant="primary">) : même
   forme que toutes les autres, pas de style à part. */
export function Label({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
  return (
    <Badge variant="primary" icon={icon ? <span className="flex h-3.5 w-3.5 items-center justify-center [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span> : undefined}>
      {children}
    </Badge>
  );
}

/* ── Smooth scroll (fluide, façon Framer) ── */
export function SmoothScroll() {
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return; // tactile: scroll natif
    let target = window.scrollY, current = window.scrollY, raf = 0, running = false;
    const clamp = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      target = Math.max(0, Math.min(target, max));
    };
    const loop = () => {
      current += (target - current) * 0.13;
      if (Math.abs(target - current) < 0.4) { current = target; running = false; window.scrollTo(0, current); return; }
      window.scrollTo(0, current);
      raf = requestAnimationFrame(loop);
    };
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return;
      e.preventDefault();
      if (!running) { current = window.scrollY; target = window.scrollY; }
      target += e.deltaY;
      clamp();
      if (!running) { running = true; raf = requestAnimationFrame(loop); }
    };
    const onKey = () => { if (!running) { target = window.scrollY; current = window.scrollY; } };
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", clamp);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", clamp);
      cancelAnimationFrame(raf);
    };
  }, []);
  return null;
}

/* ── Footer (bloc bleu + wordmark géant) ── */
/* glow = couleur de marque du réseau (triplet RGB, exception « logos tiers »)
   pour le halo au survol (.ds-glow, voir globals.css). */
const FOOTER_SOCIALS: { name: string; d: string; href?: string; glow: string }[] = [
  { name: "TikTok", glow: "209 73 227", d: "M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 00-.79-.05A6.34 6.34 0 003.15 15.2a6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.34-6.34V9.17a8.16 8.16 0 004.76 1.52v-3.4a4.85 4.85 0 01-1-.6z" },
  { name: "Instagram", glow: "192 123 237", href: "https://www.instagram.com/duupflow/", d: "M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 01-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 017.8 2zm-.2 2A3.6 3.6 0 004 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 003.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6zm9.65 1.5a1.25 1.25 0 110 2.5 1.25 1.25 0 010-2.5zM12 7a5 5 0 110 10 5 5 0 010-10zm0 2a3 3 0 100 6 3 3 0 000-6z" },
  { name: "YouTube", glow: "255 48 48", href: "https://www.youtube.com/@DuupFlow-France", d: "M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" },
  { name: "X", glow: "255 255 255", d: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" },
];
function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  /* inline-block + py : sans ça la zone tactile fait 18 px de haut sur mobile,
     bien en dessous du minimum confortable au pouce. */
  const linkClass = "inline-block py-1.5 text-sm text-white/70 transition hover:text-white";
  return (
    <div>
      <h4 className="text-sm font-semibold text-white">{title}</h4>
      <ul className="mt-4 space-y-3">
        {links.map(([l, h], i) => (
          <li key={i}>
            {/* Lien externe (http…) → <a> nouvel onglet ; interne → LocaleLink. */}
            {h.startsWith("http") ? (
              <a href={h} target="_blank" rel="noopener noreferrer" className={linkClass}>{l}</a>
            ) : (
              <Link href={h} className={linkClass}>{l}</Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
export function Footer() {
  const en = useLocale() === "en";
  const year = new Date().getFullYear();
  return (
    <footer className="relative mt-8 overflow-hidden text-white"
      style={{ background: "linear-gradient(115deg, rgb(var(--ds-accent-rgb) / 0) 40%, rgb(var(--ds-accent-rgb) / 0.55) 100%), linear-gradient(180deg, var(--ds-bg) 0%, rgb(var(--ds-primary-rgb) / 0.35) 5%, var(--ds-primary) 18%, var(--ds-primary-hover) 100%)" }}>
      <div className="mx-auto max-w-6xl px-6 pt-24">
        {/* Rangée 1 : marque + réseaux à gauche, newsletter à droite. */}
        <div className="flex flex-col gap-10 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <img src="/logo-mark.png" alt="" className="h-8 w-8 object-contain brightness-0 invert" />
              <Brand mono className="text-xl font-semibold tracking-tight" />
            </div>
            <p className="mt-4 max-w-[240px] text-sm leading-relaxed text-white/75">
              {en
                ? "Repost your best content everywhere, without ever publishing the same file twice."
                : "Republie tes meilleurs contenus partout, sans jamais publier deux fois le même fichier."}
            </p>
            <div className="mt-6 flex items-center gap-2.5">
              {FOOTER_SOCIALS.map((s) => (
                <a key={s.name} href={s.href ?? "#"} aria-label={s.name}
                  {...(s.href ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  style={{ "--glow": s.glow } as CSSProperties}
                  className="ds-glow flex h-9 w-9 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/20 hover:bg-white/25">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor"><path d={s.d} /></svg>
                </a>
              ))}
            </div>
          </div>
          <div className="w-full md:max-w-sm">
            <h4 className="text-sm font-semibold text-white">{en ? "Stay in the loop" : "Reste informé des nouveautés"}</h4>
            <p className="mt-2 text-sm text-white/70">{en ? "Reposting tips & product updates, no spam." : "Astuces reposting & mises à jour produit, sans spam."}</p>
            <div className="mt-4 flex items-center gap-1 rounded-control bg-white p-1 shadow-2">
              <input type="email" placeholder={en ? "Your email address" : "Ton adresse email"}
                className="h-10 min-w-0 flex-1 bg-transparent px-3 text-sm text-ink outline-none placeholder:text-ink-muted" />
              <Button href="/register" variant="primary">
                {en ? "Subscribe" : "S'inscrire"}
              </Button>
            </div>
          </div>
        </div>

        {/* Rangée 2 : liens rangés par catégorie (comme les gros sites) au lieu
            d'une seule colonne « Ressources » interminable. */}
        <div className="mt-14 grid grid-cols-2 gap-10 border-t border-white/15 pt-10 md:grid-cols-4">
          <FooterCol title={en ? "Product" : "Produit"} links={[[en ? "Features" : "Fonctionnalités", "/#features"], [en ? "Pricing" : "Tarifs", "/pricing"], ["FAQ", "/#faq"]]} />
          <FooterCol title={en ? "Resources" : "Ressources"} links={[["Blog", "/blog"], [en ? "Help center" : "Centre d'aide", "/docs"], [en ? "API documentation" : "Documentation API", "/docs/api"]]} />
          <FooterCol title={en ? "Compare" : "Comparatifs"} links={[[en ? "CapCut alternative" : "Alternative à CapCut", "/capcut-alternative"], [en ? "Submagic alternative" : "Alternative à Submagic", "/submagic-alternative"], [en ? "MetaGhost alternative" : "Alternative à MetaGhost", "/metaghost-alternative"], [en ? "Reeep alternative" : "Alternative à Reeep", "/reeep-alternative"], ["Best video spoofer", "/best-video-spoofer"], ["Instagram spoofer", "/instagram-spoofer"], ["TikTok spoofer", "/tiktok-spoofer"], ["OnlyFans agency tools", "/onlyfans-agency-tools"]]} />
          <FooterCol title={en ? "Company" : "Entreprise"} links={[[en ? "Partners" : "Partenaires", "/partners"], [en ? "Affiliate program" : "Programme d'affiliation", "https://duupflow.firstpromoter.com/signup"], ["Contact", "/demo-request"]]} />
        </div>

        {/* Rangée 3 : copyright + liens légaux + langue. */}
        <div className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <p className="text-xs text-white/60">© {year} <Brand mono />. {en ? "All rights reserved." : "Tous droits réservés."}</p>
            <div className="flex gap-5 text-xs text-white/70">
              <Link href="/legal/terms" className="transition hover:text-white">{en ? "Terms" : "CGU"}</Link>
              <Link href="/legal/privacy" className="transition hover:text-white">{en ? "Privacy" : "Confidentialité"}</Link>
              <Link href="/legal" className="transition hover:text-white">{en ? "Legal" : "Mentions légales"}</Link>
            </div>
          </div>
        </div>
      </div>
      {/* Grand logotype en bas : affiché EN ENTIER (plus rogné), une seule couleur. */}
      <div aria-hidden className="pointer-events-none select-none px-4 pb-8 pt-10">
        <div className="mx-auto flex max-w-[1500px] justify-center">
          <Brand mono className="whitespace-nowrap font-bold leading-[0.9] tracking-[-0.045em] text-white/70"
            style={{ fontSize: "clamp(56px, 17vw, 260px)" }} />
        </div>
      </div>
    </footer>
  );
}
