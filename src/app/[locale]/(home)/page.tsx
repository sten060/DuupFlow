"use client";

import { Button, Card } from "@/components/ui";
import { useState, useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { GradText, Label, NavPill, Footer, SmoothScroll, Brand, SECTION_LEAD, SECTION_TITLE, SECTION_TITLE_STYLE } from "@/components/landing/shell";
import FeatureSections from "@/components/landing/FeatureSections";
import PartnersSection from "@/components/landing/PartnersSection";
import AskAI from "@/components/landing/AskAI";
import { MODULES_BG } from "@/components/landing/Bento";

/* ══════════════════════════════════════════════════════════════
 * LANDING — refonte façon template "Lunera" (thème clair, Geist).
 * Design reproduit ; contenu 100% DuupFlow.
 * Nav / Footer / SmoothScroll / Label / tokens → @/components/landing/shell
 * ══════════════════════════════════════════════════════════════ */

/* Locale courante ("en" à la racine, "fr" sous /fr) — pour le contenu bilingue. */
function useLocale(): "fr" | "en" {
  const params = useParams();
  const l = Array.isArray(params?.locale) ? params?.locale[0] : params?.locale;
  return l === "en" ? "en" : "fr";
}

/* ─── Icônes réseaux qui flottent tranquillement dans le hero ─── */
const FLOAT_SOCIALS = [
  { key: "ig", pos: "left-[9%] top-[30%]", anim: "lunera-float-a", delay: "0s", src: "/instagram%20(1)%20copie.png", alt: "Instagram" },
  { key: "tt", pos: "left-[16%] top-[64%]", anim: "lunera-float-c", delay: "1.4s", src: "/tik-tok%20copie.png", alt: "TikTok" },
  { key: "yt", pos: "right-[9%] top-[28%]", anim: "lunera-float-b", delay: "0.6s", src: "/youtube%20copie.png", alt: "YouTube" },
  { key: "x", pos: "right-[15%] top-[62%]", anim: "lunera-float-a", delay: "2s", src: "/twitter%20copie.png", alt: "X" },
  { key: "rd", pos: "left-[26%] top-[20%]", anim: "lunera-float-b", delay: "1s", src: "/reddit%20copie.png", alt: "Reddit" },
  { key: "th", pos: "right-[25%] top-[19%]", anim: "lunera-float-c", delay: "2.6s", src: "/threads%20copie.png", alt: "Threads" },
];
function FloatingSocials() {
  /* Effet « anti-aimant » : quand la souris approche, chaque pastille s'écarte
     un peu (22 px max) puis revient en douceur. La couche externe garde son
     flottement (lunera-float-*), la couche interne porte la répulsion. */
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const RADIUS = 150, MAX = 22;
    let raf = 0, mx = -9999, my = -9999;
    const apply = () => {
      raf = 0;
      refs.current.forEach((el) => {
        if (!el) return;
        const r = el.parentElement!.getBoundingClientRect();
        const dx = r.left + r.width / 2 - mx, dy = r.top + r.height / 2 - my;
        const d = Math.hypot(dx, dy);
        if (d < RADIUS && d > 0) {
          const f = (1 - d / RADIUS) * MAX;
          el.style.transform = `translate(${(dx / d) * f}px, ${(dy / d) * f}px)`;
        } else {
          el.style.transform = "translate(0, 0)";
        }
      });
    };
    const onMove = (e: PointerEvent) => { mx = e.clientX; my = e.clientY; if (!raf) raf = requestAnimationFrame(apply); };
    const onLeave = () => { mx = my = -9999; if (!raf) raf = requestAnimationFrame(apply); };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerleave", onLeave);
    return () => { window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", onLeave); cancelAnimationFrame(raf); };
  }, []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-[5] hidden lg:block">
      {FLOAT_SOCIALS.map((s, i) => (
        <div key={s.key} className={`absolute ${s.pos} ${s.anim}`} style={{ animationDelay: s.delay }}>
          <div
            ref={(el) => { refs.current[i] = el; }}
            className="flex h-16 w-16 items-center justify-center rounded-card border border-line bg-surface shadow-2 transition-transform duration-500 ease-out"
          >
            <img src={s.src} alt={s.alt} className="h-10 w-10 object-contain" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── HERO ─── */
function Hero() {
  const en = useLocale() === "en";
  return (
    <section className="relative overflow-hidden pb-14">
      {/* Fond : blanc en haut (titre/nav), bleu ciel plus bas + vague "glass" animée */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        {/* base : blanc en haut → bleu ciel au milieu → clair en bas (transition propre) */}
        {/* champ bleu → violet (même dégradé que le fond de page, continuité avec la vague) */}
        <div className="absolute inset-0" style={{ background: "linear-gradient(to right, rgb(var(--ds-primary-rgb) / 0.36) 0%, rgb(var(--ds-accent-rgb) / 0.36) 100%), var(--ds-bg)" }} />
        {/* voile blanc en haut (zone titre) qui se fond vers le champ coloré */}
        <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, var(--ds-bg) 0%, var(--ds-bg) 34%, rgb(var(--ds-bg-rgb) / 0) 60%)" }} />
        {/* halos (couleurs logo) */}
        <div className="lunera-blob-1 absolute bottom-[60px] left-[2%] h-[360px] w-[520px] rounded-full" style={{ background: "radial-gradient(circle, rgb(var(--ds-primary-rgb) / 0.30), transparent 62%)", filter: "blur(60px)" }} />
        <div className="lunera-blob-2 absolute bottom-[30px] left-[36%] h-[400px] w-[560px] rounded-full" style={{ background: "radial-gradient(circle, rgb(var(--ds-accent-rgb) / 0.22), transparent 62%)", filter: "blur(66px)" }} />
        <div className="lunera-blob-3 absolute bottom-[70px] right-[2%] h-[360px] w-[500px] rounded-full" style={{ background: "radial-gradient(circle, rgb(var(--ds-primary-rgb) / 0.2), transparent 62%)", filter: "blur(58px)" }} />
        {/* vague arrière (profondeur, floue) */}
        <div className="lunera-wave-x absolute bottom-[0px] left-0 h-[430px] w-[200%]"
          style={{ filter: "blur(11px)", opacity: 0.5, animationDuration: "26s", maskImage: "linear-gradient(to bottom,transparent 10%,#000 26%,#000 64%,transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom,transparent 10%,#000 26%,#000 64%,transparent 100%)" }}>
          <svg viewBox="0 0 2880 430" preserveAspectRatio="none" className="h-full w-full">
            <defs><linearGradient id="lwb" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#7bb8ff" /><stop offset="12.5%" stopColor="#4f7bff" /><stop offset="25%" stopColor="#6a4de0" /><stop offset="37.5%" stopColor="#4f7bff" /><stop offset="50%" stopColor="#7bb8ff" /><stop offset="62.5%" stopColor="#4f7bff" /><stop offset="75%" stopColor="#6a4de0" /><stop offset="87.5%" stopColor="#4f7bff" /><stop offset="100%" stopColor="#7bb8ff" /></linearGradient></defs>
            <path d="M0,160 C300,70 540,70 780,150 C1020,230 1260,240 1440,160 C1680,70 1920,70 2160,160 C2400,240 2640,240 2880,160 L2880,430 L0,430 Z" fill="url(#lwb)" />
          </svg>
        </div>
        {/* vague avant : dégradé logo + relief 3D (glass) + brillance sur l'arête */}
        <div className="lunera-wave-x absolute bottom-[26px] left-0 h-[430px] w-[200%]"
          style={{ filter: "blur(0.5px)", maskImage: "linear-gradient(to bottom,transparent 8%,#000 24%,#000 62%,transparent 100%)", WebkitMaskImage: "linear-gradient(to bottom,transparent 8%,#000 24%,#000 62%,transparent 100%)" }}>
          <svg viewBox="0 0 2880 430" preserveAspectRatio="none" className="h-full w-full">
            <defs>
              <linearGradient id="lwf" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#93c9ff" /><stop offset="12.5%" stopColor="#5a8bff" /><stop offset="25%" stopColor="#8a63ff" /><stop offset="37.5%" stopColor="#5a8bff" /><stop offset="50%" stopColor="#93c9ff" /><stop offset="62.5%" stopColor="#5a8bff" /><stop offset="75%" stopColor="#8a63ff" /><stop offset="87.5%" stopColor="#5a8bff" /><stop offset="100%" stopColor="#93c9ff" /></linearGradient>
              <linearGradient id="lwShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(255,255,255,0.55)" /><stop offset="18%" stopColor="rgba(255,255,255,0)" /><stop offset="60%" stopColor="rgba(20,28,84,0)" /><stop offset="100%" stopColor="rgba(20,28,84,0.45)" /></linearGradient>
            </defs>
            <path d="M0,130 C240,50 480,50 720,130 C960,210 1200,210 1440,130 C1680,50 1920,50 2160,130 C2400,210 2640,210 2880,130 L2880,430 L0,430 Z" fill="url(#lwf)" />
            <path d="M0,130 C240,50 480,50 720,130 C960,210 1200,210 1440,130 C1680,50 1920,50 2160,130 C2400,210 2640,210 2880,130 L2880,430 L0,430 Z" fill="url(#lwShade)" />
            <path d="M0,130 C240,50 480,50 720,130 C960,210 1200,210 1440,130 C1680,50 1920,50 2160,130 C2400,210 2640,210 2880,130" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="8" strokeLinecap="round" />
            <path d="M0,130 C240,50 480,50 720,130 C960,210 1200,210 1440,130 C1680,50 1920,50 2160,130 C2400,210 2640,210 2880,130" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>
        {/* clarté derrière les boutons/étoiles (lisibilité) */}
        <div className="absolute inset-0" style={{ background: "radial-gradient(52% 38% at 50% 60%, rgba(255,255,255,0.82) 0%, rgba(255,255,255,0.42) 44%, transparent 74%)" }} />
      </div>

      <FloatingSocials />

      <div className="relative z-10 mx-auto max-w-5xl px-6 pt-40 text-center sm:pt-48">
        <span className="ds-glow mb-6 inline-flex max-w-full items-center gap-2 rounded-control bg-surface/80 px-4 py-2 text-sm font-medium text-ink shadow-1 ring-1 ring-line backdrop-blur">
          {/* Survol : même halo que les boutons à icône (.ds-glow). */}
          <img src="/logo-mark.png" alt="" className="h-4 w-4 object-contain" />
          <span>{en ? <>800 agencies repost with <Brand /></> : <>800 agences repost avec <Brand /></>}</span>
        </span>
        <h1 className="mx-auto text-5xl font-medium text-ink">
          {en ? <>Multiply your content<br /><span className="lunera-highlight font-semibold">by 100</span> effortlessly</> : <>Multiplie ton contenu<br /><span className="lunera-highlight font-semibold">par 100</span> sans effort</>}
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-ink-muted sm:text-xl">
          {en
            ? "Duplicate your content, let AI create variants, and feed all your accounts in minutes."
            : "Duplique ton contenu, laisse l’IA créer des variantes, et alimente tous tes comptes en quelques minutes."}
        </p>

        {/* Boutons (remplacent le téléphone et les mockups) */}
        <div className="mt-12 flex flex-col items-center gap-7 sm:mt-14">
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button variant="special" href="/register">
              {en ? "Get started" : "Commencer maintenant"}
            </Button>
          </div>
        </div>

      </div>
    </section>
  );
}

/* ─── BLOC DÉMO (placeholder — gros bloc à remplir plus tard) ─── */
function DemoBlock() {
  const params = useParams();
  const isFr = (Array.isArray(params?.locale) ? params?.locale[0] : params?.locale) !== "en";
  return (
    <section className="px-6 pb-20 pt-8">
      <div className="relative mx-auto max-w-6xl">
        {/* Pastille posée sur le cadrant (chevauche le bord supérieur) */}
        <div className="absolute left-1/2 top-0 z-20 hidden -translate-x-1/2 -translate-y-1/2 md:block">
          <Button variant="secondary" href="/#features" aria-label={isFr ? "C'est quoi DuupFlow ?" : "What is DuupFlow?"} className="lunera-bob shadow-2">
            <img src="/logo-mark.png" alt="" className="h-5 w-5 object-contain" />
            <span className="text-sm font-semibold text-ink">{isFr ? "C'est quoi " : "What is "}<Brand />{isFr ? " ?" : "?"}</span>
          </Button>
        </div>
        <div className="relative flex aspect-[16/8] items-center justify-center overflow-hidden rounded-card border border-line bg-surface shadow-2">
          {/* Versions web allégées (faststart = lecture dès les 1ers octets) :
              720p ~2,7 Mo sur mobile, 1080p ~6 Mo ailleurs. Le poster = 1re image
              de la vidéo, donc aucune saute visuelle au démarrage. */}
          <video
            key={isFr ? "fr" : "en"}
            poster={isFr ? "/demo-duupflow-fr-v2-poster.jpg" : "/demo-us-poster.jpg"}
            className="absolute inset-0 h-full w-full object-cover"
            controls
            playsInline
            preload="auto"
            autoPlay
            muted
            loop
          >
            <source media="(max-width: 767px)" src={isFr ? "/demo-duupflow-fr-v2-720.mp4" : "/demo-us-720.mp4"} type="video/mp4" />
            <source src={isFr ? "/demo-duupflow-fr-v2-1080.mp4" : "/demo-us-1080.mp4"} type="video/mp4" />
          </video>
        </div>
      </div>
    </section>
  );
}

/* ─── TÉMOIGNAGES + STATS ─── */
const REVIEWS = {
  fr: [
    {
      f: { n: "Mélanie R.", r: "Créatrice, 6 comptes TikTok", q: "Je reposte mon meilleur reel sur tous mes comptes le même jour, sans jamais me faire flag pour doublon. Mon reach a doublé.", av: 5 },
      b: { n: "Léa M.", r: "Créatrice lifestyle", q: "Avant je ré-uploadais à la main et je me faisais shadowban. Là chaque copie passe pour un original, mes vues sont stables partout.", av: 1 },
    },
    {
      f: { n: "Yanis B.", r: "Agence social media", q: "On gère 12 clients. DuupFlow nous fait gagner des heures : une vidéo devient 20 fichiers uniques en 3 minutes.", av: 6 },
      b: { n: "Thomas D.", r: "Growth agency", q: "On a triplé le nombre de posts sans embaucher. Le batch de 20 variantes en un clic, c'est ce qui nous manquait.", av: 2 },
    },
    {
      f: { n: "Sacha L.", r: "Agence OFM", q: "Le volume de créatives qu'on peut sortir maintenant est incomparable. Chaque variante est traitée comme du neuf par les algos.", av: 7 },
      b: { n: "Inès B.", r: "E-commerce DNVB", q: "Nos UGC tournent sur 5 comptes en parallèle sans jamais être détectés comme du repost. Le ROAS a suivi.", av: 3 },
    },
  ],
  en: [
    {
      f: { n: "Mélanie R.", r: "Creator, 6 TikTok accounts", q: "I repost my best reel to all my accounts the same day, without ever getting flagged for duplicates. My reach doubled.", av: 5 },
      b: { n: "Léa M.", r: "Lifestyle creator", q: "I used to re-upload by hand and got shadowbanned. Now every copy passes as an original — my views are steady everywhere.", av: 1 },
    },
    {
      f: { n: "Yanis B.", r: "Social media agency", q: "We manage 12 clients. DuupFlow saves us hours: one video becomes 20 unique files in 3 minutes.", av: 6 },
      b: { n: "Thomas D.", r: "Growth agency", q: "We tripled our number of posts without hiring. The one-click batch of 20 variants is exactly what we were missing.", av: 2 },
    },
    {
      f: { n: "Sacha L.", r: "OFM agency", q: "The volume of creatives we can ship now is unmatched. Every variant is treated as brand-new by the algorithms.", av: 7 },
      b: { n: "Inès B.", r: "E-commerce DNVB", q: "Our UGC runs on 5 accounts in parallel without ever being detected as reposts. ROAS followed.", av: 3 },
    },
  ],
};
const STATS = [
  { value: 800, suffix: "+", decimals: 0, label: { fr: "Agences", en: "Agencies" } },
  { value: 99.9, suffix: "%", decimals: 1, label: { fr: "Disponibilité", en: "Uptime" } },
  { value: 40, suffix: "K+", decimals: 0, label: { fr: "Vidéos générées / mois", en: "Videos generated / month" } },
];

/* Compteur qui s'anime de 0 à la valeur quand il entre à l'écran (easeOutExpo). */
function AnimatedStat({ value, suffix = "", decimals = 0, label, locale = "fr" }: { value: number; suffix?: string; decimals?: number; label: string; locale?: "fr" | "en" }) {
  const ref = useRef<HTMLDivElement>(null);
  // Valeur RÉELLE au premier rendu (serveur) : le HTML lu sans JavaScript
  // (Google, IA) affiche « 800+ », pas « 0+ ». Côté navigateur, si le compteur
  // n'est pas encore à l'écran, on le remet à 0 pour jouer l'animation.
  const [display, setDisplay] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) return; // déjà visible : on garde la valeur
    setDisplay(0);
    let raf = 0, started = false;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || started) return;
      started = true;
      io.disconnect();
      const dur = 1700, t0 = performance.now();
      const tick = (now: number) => {
        const p = Math.min((now - t0) / dur, 1);
        const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p); // easeOutExpo
        setDisplay(eased * value);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [value]);
  const formatted = display.toLocaleString(locale === "en" ? "en-US" : "fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <div ref={ref} className="text-center">
      <p className="text-3xl font-semibold tabular-nums leading-none text-ink">
        {formatted}{suffix}
      </p>
      <p className="mt-1.5 text-sm text-ink-muted">{label}</p>
    </div>
  );
}
function Stars() {
  return (
    <div className="flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} className="h-4 w-4" viewBox="0 0 24 24" fill="#f6b100"><path d="M12 2l2.9 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l7.1-1.01L12 2z" /></svg>
      ))}
    </div>
  );
}
function ReviewFace({ n, r, q, av, back = false }: { n: string; r: string; q: string; av: number; back?: boolean }) {
  return (
    <div className={`review-glass absolute inset-0 flex flex-col rounded-card p-6 [backface-visibility:hidden] ${back ? "[transform:rotateY(180deg)]" : ""}`}>
      <Stars />
      <p className="mt-3 flex-1 text-base leading-relaxed text-ink">“{q}”</p>
      <div className="mt-4 flex items-center gap-3">
        <img src={`/testimonials/_ (${av}).jpeg`} alt="" className="h-10 w-10 rounded-full object-cover" />
        <div>
          <p className="text-sm font-semibold text-ink">{n}</p>
          <p className="text-sm text-ink-muted">{r}</p>
        </div>
      </div>
    </div>
  );
}
function Testimonials() {
  const loc = useLocale();
  return (
    <section className="px-6 py-20 sm:py-24">
      <div className="mx-auto max-w-6xl">
        <div className="text-center">
          <Label>{loc === "en" ? "Testimonials" : "Témoignages"}</Label>
          <h2 className={`mx-auto mt-7 max-w-2xl ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
            {loc === "en" ? <>They already repost with <Brand />.</> : <>Ils repostent déjà avec <Brand />.</>}
          </h2>
        </div>
        <div className="relative mt-12 grid gap-5 md:grid-cols-3">
          {/* Halos derrière les cartes : donnent du relief au verre */}
          <span aria-hidden className="pointer-events-none absolute left-0 top-6 -z-10 h-56 w-[45%] rounded-full bg-primary/25 blur-[70px] sm:-left-10" />
          <span aria-hidden className="pointer-events-none absolute right-0 bottom-0 -z-10 h-56 w-[45%] rounded-full bg-accent/25 blur-[70px] sm:-right-10" />
          {REVIEWS[loc].map((r, i) => (
            <div key={i} className="group h-[250px] [perspective:1400px]">
              <div className="relative h-full w-full transition-transform duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] [transform-style:preserve-3d] group-hover:[transform:rotateY(180deg)]">
                <ReviewFace n={r.f.n} r={r.f.r} q={r.f.q} av={r.f.av} />
                <ReviewFace n={r.b.n} r={r.b.r} q={r.b.q} av={r.b.av} back />
              </div>
            </div>
          ))}
        </div>
        {/* 3 colonnes en mobile = 96 px par stat, avec des libellés sur 3 lignes.
            On empile en dessous de sm. */}
        <div className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-3 sm:gap-5">
          {STATS.map((s, i) => (
            <AnimatedStat key={i} value={s.value} suffix={s.suffix} decimals={s.decimals} label={s.label[loc]} locale={loc} />
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── FAQ ─── */
const FAQS = {
  fr: [
    { q: "DuupFlow va me servir à quoi ?", a: "DuupFlow te sert à republier tes meilleurs contenus partout sans être pénalisé. Tu transformes une seule vidéo en dizaines de variantes uniques, prêtes à poster sur plusieurs comptes et plusieurs plateformes — et tu peux même les monter automatiquement avec l'éditeur IA." },
    { q: "Quels sont les avantages d'utiliser DuupFlow ?", a: "Tu fais du volume de contenu sans effort supplémentaire : à partir d'un seul fichier, tu génères autant de variantes uniques que tu veux, chacune ré-encodée en profondeur. Tu alimentes plusieurs comptes, tu testes plus de formats et tu multiplies tes chances de percer — le tout en quelques secondes." },
    { q: "Concrètement, qu'est-ce qui est modifié dans mes vidéos ?", a: "Les métadonnées (appareil, date, encodeur, géolocalisation), une signature visuelle via des micro-variations sous le seuil de perception, et une empreinte binaire unique. Le fichier est ensuite entièrement ré-encodé. Ton montage, ton audio et ton cadrage restent identiques à l'original." },
    { q: "Est-ce que la qualité baisse ?", a: "Non. La résolution et le bitrate d'origine sont conservés : une 1080p reste 1080p, une 4K reste 4K. Aucune perte visible à l'écran." },
    { q: "Combien de variantes puis-je générer ?", a: "Autant que ton plan le permet : jusqu'à 300 vidéos par mois avec Solo, et un nombre illimité avec Pro et Agence. Chaque variante ressort unique, prête à alimenter plusieurs comptes." },
    { q: "Ça marche sur quelles plateformes ?", a: "Toutes. DuupFlow prépare les fichiers, tu postes où tu veux : TikTok, Instagram, YouTube, X, Reddit, Threads…" },
    { q: "L'éditeur IA, c'est quoi ?", a: "Un agent de montage piloté par conversation : tu uploades tes rushes, tu donnes une vidéo de référence et tu décris le montage voulu. L'IA (Claude) assemble la vidéo à ta place, puis en génère autant de variantes différentes que tu veux. Inclus dans les plans Solo, Pro et Agence." },
  ],
  en: [
    { q: "What is DuupFlow for?", a: "DuupFlow lets you repost your best content everywhere without getting penalized. Turn a single video into dozens of unique variants, ready to post across multiple accounts and platforms — and you can even edit them automatically with the AI editor." },
    { q: "What are the benefits of using DuupFlow?", a: "You scale your content with no extra effort: from a single file, generate as many unique variants as you want, each one re-encoded from the ground up. You feed multiple accounts, test more formats and multiply your chances of breaking through — all in a few seconds." },
    { q: "What exactly gets modified in my videos?", a: "The metadata (device, date, encoder, geolocation), a visual signature via micro-variations below the perception threshold, and a unique binary fingerprint. The file is then fully re-encoded. Your edit, audio and framing stay identical to the original." },
    { q: "Does quality drop?", a: "No. The original resolution and bitrate are kept: 1080p stays 1080p, 4K stays 4K. No visible loss on screen." },
    { q: "How many variants can I generate?", a: "As many as your plan allows: up to 300 videos per month on Solo, and unlimited on Pro and Agency. Every variant comes out unique, ready to feed multiple accounts." },
    { q: "Which platforms does it work on?", a: "All of them. DuupFlow prepares the files, you post wherever you want: TikTok, Instagram, YouTube, X, Reddit, Threads…" },
    { q: "What is the AI editor?", a: "A conversation-driven editing agent: you upload your footage, hand it a reference video and describe the edit you want. The AI (Claude) assembles the video for you, then generates as many different variations as you want. Included in the Solo, Pro and Agency plans." },
  ],
};
function FAQ() {
  const loc = useLocale();
  return (
    <section id="faq" className="px-6 py-20 sm:py-28">
      <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
        {/* Gauche — titre + CTA */}
        <div className="lg:pt-4">
          <Label>FAQ</Label>
          <h2 className={`mt-7 ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
            {loc === "en" ? <>The questions<br className="hidden sm:block" /> <GradText>you're asking.</GradText></> : <>Les questions<br className="hidden sm:block" /> <GradText>que tu te poses.</GradText></>}
          </h2>
          <p className={`mt-5 max-w-sm ${SECTION_LEAD}`}>
            {loc === "en" ? "Everything you need to know before getting started." : "Tout ce qu'il faut savoir avant de te lancer."}
          </p>
          <Button variant="secondary" href="/demo-request" className="mt-8">
            {loc === "en" ? "Ask a question" : "Poser une question"}
          </Button>
        </div>

        {/* Droite — accordéon dans un panneau clair */}
        <Card variant="subtle" padding="none" className="p-3 sm:p-4">
          <div className="space-y-3">
            {FAQS[loc].map((f, i) => (
              <div key={i} className="group overflow-hidden rounded-card border border-line bg-surface shadow-1 transition-colors hover:border-primary">
                <div className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left">
                  <span className="text-base font-medium text-ink">{f.q}</span>
                  <span className="shrink-0 text-xl leading-none text-ink-muted transition-transform duration-300 group-hover:rotate-45">+</span>
                </div>
                <div className="max-h-0 overflow-hidden transition-[max-height] duration-[350ms] ease group-hover:max-h-[320px]">
                  <p className="px-6 pb-6 text-base leading-relaxed text-ink-muted">{f.a}</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </section>
  );
}

/* ─── CTA ─── */
function CTA() {
  const en = useLocale() === "en";
  return (
    <section className="px-6 pb-10">
      {/* Même fond bleuté à halos que la section des modules ; reflets de verre sur les bords. */}
      <div className="mx-auto max-w-6xl overflow-hidden rounded-card px-8 py-16 text-center sm:py-20"
        style={{ background: MODULES_BG }}>
        <h2 className={`mx-auto max-w-2xl ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
          {en ? <>Still not sure DuupFlow is <GradText>right for you</GradText>?</> : <>Pas encore sûr que DuupFlow soit <GradText>fait pour toi</GradText> ?</>}
        </h2>
        <p className={`mx-auto mt-4 max-w-xl ${SECTION_LEAD}`}>
          {en
            ? "Let ChatGPT, Claude or Perplexity think it through for you. Click a button and see what your favorite AI says about DuupFlow."
            : "Laisse ChatGPT, Claude ou Perplexity réfléchir à ta place. Clique sur un bouton et découvre ce que ton IA préférée pense de DuupFlow."}
        </p>
        <div className="mx-auto mt-8 max-w-xs sm:max-w-none">
          <AskAI locale={en ? "en" : "fr"} />
        </div>
      </div>
    </section>
  );
}


/* ─── PAGE ─── */
export default function LandingPage() {
  const locale = useLocale();
  return (
    <div className="lunera min-h-screen text-ink" style={{ background: "linear-gradient(to right, rgb(var(--ds-primary-rgb) / 0.36) 0%, rgb(var(--ds-accent-rgb) / 0.36) 100%), var(--ds-bg)" }}>
      <SmoothScroll />
      <NavPill />
      {/* Zone bleue : le bleu de la vague descend jusqu'en bas du bloc démo */}
      <Hero />
      <DemoBlock />
      {/* Englobage blanc arrondi à partir de Fonctionnalités */}
      <div className="relative z-10 rounded-t-card bg-canvas">
        {/* Grille fine "blueprint" bleuté/violet qui se fond (Features → Avant/après) */}
        <div className="relative overflow-hidden">
          <div aria-hidden className="pointer-events-none absolute inset-0"
            style={{
              backgroundImage: "linear-gradient(to right, rgb(var(--ds-primary-rgb) / 0.07) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--ds-primary-rgb) / 0.07) 1px, transparent 1px)",
              backgroundSize: "130px 130px",
              maskImage: "radial-gradient(122% 88% at 50% 32%, #000 42%, transparent 92%)",
              WebkitMaskImage: "radial-gradient(122% 88% at 50% 32%, #000 42%, transparent 92%)",
            }} />
          <div className="relative">
            <FeatureSections />
          </div>
        </div>
        <PartnersSection locale={locale} />
        <Testimonials />
        <FAQ />
        <CTA />
        <Footer />
      </div>
    </div>
  );
}
