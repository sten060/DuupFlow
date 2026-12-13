"use client";

import Link from "@/components/LocaleLink";
import { useEffect, useRef, useState, Fragment } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { NavPill, Footer, SmoothScroll } from "@/components/landing/shell";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { cardClasses } from "@/components/ui/Card";
import { PLAN_PRICES } from "@/lib/pricing-display";
import ApiMcpCompare from "@/components/marketing/ApiMcpCompare";

/* Mot-clé en dégradé de marque (usage autorisé : un mot-clé de titre). */
const G = "bg-brand-gradient bg-clip-text text-transparent";

/* ─── Pricing FAQ keys ─── */
const PRICING_FAQ_KEYS = [
  { qKey: "tarifs.pricingFaq1Q", aKey: "tarifs.pricingFaq1A" },
  { qKey: "tarifs.pricingFaq2Q", aKey: "tarifs.pricingFaq2A" },
  { qKey: "tarifs.pricingFaq3Q", aKey: "tarifs.pricingFaq3A" },
  { qKey: "tarifs.pricingFaq4Q", aKey: "tarifs.pricingFaq4A" },
  { qKey: "tarifs.pricingFaq5Q", aKey: "tarifs.pricingFaq5A" },
  { qKey: "tarifs.pricingFaq8Q", aKey: "tarifs.pricingFaq8A" },
  { qKey: "tarifs.pricingFaq6Q", aKey: "tarifs.pricingFaq6A" },
  { qKey: "tarifs.pricingFaq7Q", aKey: "tarifs.pricingFaq7A" },
];

/* ─── Avis clients — bande façon Tella : phrase + avatar, marquee infini ─── */
const TESTIMONIAL_META = [
  { key: "tarifs.testimonial1", avatar: "/testimonials/_ (1).jpeg" },
  { key: "tarifs.testimonial2", avatar: "/testimonials/_ (2).jpeg" },
  { key: "tarifs.testimonial3", avatar: "/testimonials/_ (3).jpeg" },
  { key: "tarifs.testimonial4", avatar: "/testimonials/_ (4).jpeg" },
  { key: "tarifs.testimonial5", avatar: "/testimonials/_ (5).jpeg" },
  { key: "tarifs.testimonial6", avatar: "/testimonials/_ (6).jpeg" },
  { key: "tarifs.testimonial7", avatar: "/testimonials/_ (7).jpeg" },
  { key: "tarifs.testimonial8", avatar: "/testimonials/_ (8).jpeg" },
  { key: "tarifs.testimonial9", avatar: "/testimonials/_.jpeg" },
  { key: "tarifs.testimonial10", avatar: "/testimonials/Ig sascha07__.jpeg" },
  { key: "tarifs.testimonial11", avatar: "/testimonials/OFM = @melvin_ofm.jpeg" },
  { key: "tarifs.testimonial12", avatar: "/testimonials/hunter davenport _ the play _ briar u.jpeg" },
];

function TestimonialsMarquee() {
  const { t } = useTranslation();
  return (
    <div className="relative mt-16 -mx-6 overflow-hidden">
      <style>{`
        @keyframes testimonials-marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .testimonials-track { animation: testimonials-marquee 90s linear infinite; }
        .testimonials-track:hover { animation-play-state: paused; }
      `}</style>

      {/* Voiles de fondu sur les bords */}
      <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-24 sm:w-40 z-10"
        style={{ background: "linear-gradient(90deg, var(--ds-bg) 0%, rgb(var(--ds-bg-rgb) / 0) 100%)" }} />
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-24 sm:w-40 z-10"
        style={{ background: "linear-gradient(270deg, var(--ds-bg) 0%, rgb(var(--ds-bg-rgb) / 0) 100%)" }} />

      <div className="testimonials-track flex items-center gap-14 sm:gap-20" style={{ width: "max-content" }}>
        {/* Rendu deux fois pour une boucle sans couture */}
        {[...TESTIMONIAL_META, ...TESTIMONIAL_META].map((m, i) => (
          <div key={i} className="flex items-center gap-3.5 shrink-0">
            <img src={m.avatar} alt="" className="h-9 w-9 sm:h-10 sm:w-10 rounded-full object-cover shrink-0" />
            <p className="text-base sm:text-xl text-ink whitespace-nowrap">
              {t(m.key)}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function CheckIcon({ color }: { color: string }) {
  return (
    <div
      className="h-5 w-5 rounded-full flex items-center justify-center shrink-0 mt-0.5"
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 25%, transparent)` }}
    >
      <svg className="h-2.5 w-2.5" fill="none" viewBox="0 0 24 24" stroke={color} strokeWidth="3">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </div>
  );
}

/* Accès à l'éditeur IA (propulsé par Claude) — logo Claude au lieu du check */
function AiEditorFeature() {
  const { t } = useTranslation();
  return (
    <li className="flex items-start gap-3 text-sm font-medium text-ink">
      <img src="/claude-color.svg" alt="Claude" className="h-5 w-5 object-contain shrink-0 mt-0.5" />
      {t("tarifs.featAiEditor")}
    </li>
  );
}

/* Features available on every plan — Google Drive import (with logo) + file compressor + scraper */
function UniversalFeatures({ color }: { color: string }) {
  const { t } = useTranslation();
  return (
    <>
      <li className="flex items-start gap-3 text-sm text-ink">
        <img src="/app/icons8-google-drive-96.png" alt="Google Drive" className="h-5 w-5 object-contain shrink-0 mt-0.5" />
        {t("tarifs.featGoogleDrive")}
      </li>
      <li className="flex items-start gap-3 text-sm text-ink">
        <CheckIcon color={color} />
        {t("tarifs.featCompressor")}
      </li>
      <li className="flex items-start gap-3 text-sm text-ink">
        <CheckIcon color={color} />
        {t("tarifs.featScraper")}
      </li>
    </>
  );
}

/* Plan icons — sit in a rounded-square badge at the top of each card (screen-2 layout) */
function PlanIcon({ plan, color }: { plan: "solo" | "pro" | "agency"; color: string }) {
  return (
    <div
      className="h-11 w-11 sm:h-12 sm:w-12 rounded-card flex items-center justify-center shrink-0"
      style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 24%, transparent)` }}
    >
      <svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {plan === "agency" ? (
          /* Four rings — a whole roster of creators, run by one team */
          <>
            <circle cx="8.5" cy="8.5" r="4" />
            <circle cx="15.5" cy="8.5" r="4" />
            <circle cx="8.5" cy="15.5" r="4" />
            <circle cx="15.5" cy="15.5" r="4" />
          </>
        ) : plan === "solo" ? (
          /* Two interlocking rings — an original and its copy (DuupFlow duplication motif) */
          <>
            <circle cx="9" cy="12" r="5" />
            <circle cx="15" cy="12" r="5" />
          </>
        ) : (
          /* Three interconnected rings — duplication at scale for creators & agencies */
          <>
            <circle cx="12" cy="8" r="4.3" />
            <circle cx="8" cy="15" r="4.3" />
            <circle cx="16" cy="15" r="4.3" />
          </>
        )}
      </svg>
    </div>
  );
}

type Plan = {
  id: "solo" | "pro" | "agency";
  name: string;
  desc: string;
  price: string;
  color: string;
  cta: string;
  note?: string;
  href: string;
  demoHref: string;
  popular: boolean;
  features: string[];
};

/* ─── Toggle Mensuel / Annuel ───
   Prix : src/lib/pricing-display.ts (affichage). Annuel −29 % arrondi :
   Solo 28 € · Pro 70 € · Agence 141 € (336 / 840 / 1 692 € facturés par Stripe).
   Starter (19€) n'est plus vendu : ses abonnés actuels le gardent, mais il
   n'apparaît plus ici. */
const MONTHLY_NUM: Record<string, number> = { solo: PLAN_PRICES.solo.monthly, pro: PLAN_PRICES.pro.monthly, agency: PLAN_PRICES.agency.monthly };
const YEARLY_NUM: Record<string, number> = { solo: PLAN_PRICES.solo.yearlyPerMonth, pro: PLAN_PRICES.pro.yearlyPerMonth, agency: PLAN_PRICES.agency.yearlyPerMonth };

/* Compteur animé : quand la cible change (switch mensuel ↔ annuel), la valeur
   file vers la nouvelle en ~0,5s avec une décélération douce. */
function useCountUp(target: number, duration = 500) {
  const [value, setValue] = useState(target);
  const prev = useRef(target);
  useEffect(() => {
    const from = prev.current;
    prev.current = target;
    if (from === target) return;
    let raf: number;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(from + (target - from) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // Onglet masqué : rAF est suspendu par le navigateur — on garantit quand
    // même l'atterrissage sur la valeur finale.
    const settle = setTimeout(() => setValue(target), duration + 80);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [target, duration]);
  return value;
}

function AnimatedPrice({ amount, locale }: { amount: number; locale: string }) {
  const v = useCountUp(amount);
  // Une décimale seulement si le prix cible en a une (13,5€) — sinon entier.
  const str = Number.isInteger(amount)
    ? String(Math.round(v))
    : v.toFixed(1).replace(".", locale === "en" ? "." : ",");
  return <>{str}€</>;
}

function BillingToggle({ yearly, onChange }: { yearly: boolean; onChange: (v: boolean) => void }) {
  const { t } = useTranslation();
  const base = "rounded-control px-5 py-2 text-sm font-semibold transition";
  return (
    <div className="-mt-6 mb-9 flex justify-center">
      <div className="inline-flex items-center gap-1 rounded-control border border-line bg-subtle p-1">
        <button type="button" onClick={() => onChange(false)}
          className={`${base} ${yearly ? "text-ink-muted hover:text-ink" : "bg-surface text-ink shadow-1"}`}>
          {t("tarifs.billingMonthly")}
        </button>
        <button type="button" onClick={() => onChange(true)}
          className={`${base} inline-flex items-center gap-2 ${yearly ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"}`}>
          {t("tarifs.billingYearly")}
          <Badge variant="success">{t("tarifs.yearlyBadge")}</Badge>
        </button>
      </div>
    </div>
  );
}

function PricingCards({ yearly }: { yearly: boolean }) {
  const { t, locale } = useTranslation();

  const soloFeatures = [
    t("tarifs.soloFeature1"),
    t("tarifs.soloFeature2"),
    t("tarifs.soloFeature3"),
    t("tarifs.tokensSolo"),
    t("tarifs.soloFeature4"),
    t("tarifs.soloFeature8"),
    t("tarifs.featDriveExport"),
    t("tarifs.featExport4k"),
  ];

  // Pro = « Tout le plan Solo » + ce qui s'ajoute : Variation IA, Drive,
  // compresseur et scraper sont dans le Solo, pas répétés ici.
  const proFeatures = [
    t("tarifs.proIncludesSolo"),
    t("tarifs.proFeature1"),
    t("tarifs.proFeature2"),
    t("tarifs.proFeature3"),
    t("tarifs.featTexts"),
    t("tarifs.featFastEdit"),
    t("tarifs.tokensPro"),
    t("tarifs.proFeature6"),
    t("tarifs.featWorkspacesPro"),
    t("tarifs.featRoles"),
    t("tarifs.featAdminView"),
    t("tarifs.proFeature8"),
    t("tarifs.proFeature9"),
    t("tarifs.featExport4k"),
  ];

  // Agence = « Tout le plan Pro » + ce qui s'ajoute : pas de redite des points du Pro.
  const agencyFeatures = [
    t("tarifs.agencyFeature1"),
    t("tarifs.tokensAgency"),
    t("tarifs.agencyFeature2"),
    t("tarifs.featWorkspacesAgency"),
    t("tarifs.agencyOnboarding"),
    t("tarifs.agencySupport"),
  ];

  const plans: Plan[] = [
    {
      id: "solo",
      name: t("tarifs.planSolo"),
      desc: t("tarifs.soloDesc"),
      price: `${PLAN_PRICES.solo.monthly}€`,
      color: "var(--ds-accent)",
      cta: t("tarifs.commencer"),
      href: "/register?plan=solo",
      demoHref: "/demo-request?plan=solo",
      popular: false,
      features: soloFeatures,
    },
    {
      id: "pro",
      name: t("tarifs.planPro"),
      desc: t("tarifs.proDesc"),
      price: `${PLAN_PRICES.pro.monthly}€`,
      color: "var(--ds-primary)",
      cta: t("tarifs.commencer"),
      href: "/register?plan=pro",
      demoHref: "/demo-request?plan=pro",
      popular: true,
      features: proFeatures,
    },
    {
      id: "agency",
      name: t("tarifs.planAgency"),
      desc: t("tarifs.agencyDesc"),
      price: `${PLAN_PRICES.agency.monthly}€`,
      color: "var(--ds-primary)",
      cta: t("tarifs.commencer"),
      href: "/register?plan=agency",
      demoHref: "/demo-request?plan=agency",
      popular: false,
      features: agencyFeatures,
    },
  ];

  return (
    <div id="plans" className="scroll-mt-24 grid grid-cols-1 md:grid-cols-3 gap-6 max-w-6xl mx-auto">
      {plans.map((p) => (
        <div
          key={p.id}
          className={cardClasses({ variant: p.popular ? "featured" : "default", padding: "none", className: "relative flex flex-col" })}
        >
          {/* Plan mis en avant : pastille « accent » posée sur le bord haut. */}
          {p.popular && (
            <div className="absolute -top-3.5 left-1/2 z-20 -translate-x-1/2">
              <Badge variant="accent" className="bg-surface shadow-1 ring-1 ring-accent/30">{t("tarifs.mostPopular")}</Badge>
            </div>
          )}

          <div className="relative z-10 p-5 sm:p-8 flex flex-col flex-1">
            {/* Icon + title + subtitle + price */}
            <PlanIcon plan={p.id} color={p.color} />
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <h3 className="text-xl font-bold text-ink">{p.name}</h3>
              {/* L'argument clé du Pro : l'API Cloud + MCP incluse dès 99 €. */}
              {p.id === "pro" && <Badge variant="primary">{t("tarifs.proApiBadge")}</Badge>}
            </div>
            <p className="text-ink-muted text-sm mt-1">{p.desc}</p>
            <div className="mt-4 mb-6">
              <div className="flex items-baseline gap-1.5">
                <span className="text-4xl font-bold text-ink">
                  <AnimatedPrice amount={yearly ? YEARLY_NUM[p.id] : MONTHLY_NUM[p.id]} locale={locale} />
                </span>
                <span className="text-ink-muted text-sm">{t("tarifs.perMonth")}</span>
                {yearly && <span className="text-lg text-ink-muted line-through">{p.price}</span>}
              </div>
              {yearly && (
                <p className="mt-1.5 text-xs text-ink-muted">{t("tarifs.yearlyFreeMonth")}</p>
              )}
            </div>

            {/* CTA : le plan mis en avant porte le seul bouton « special » de la grille. */}
            <Button
              href={yearly ? `${p.href}&billing=yearly` : p.href}
              variant={p.popular ? "special" : "primary"}
              fullWidth
            >
              {p.cta}
            </Button>
            {p.note && (
              <p className="mt-2.5 text-center text-xs text-ink-muted">{p.note}</p>
            )}

            {/* Features */}
            <ul className="space-y-3.5 flex-1 mt-7">
              {p.id === "solo" && <AiEditorFeature />}
              {p.features.map((f, i) => (
                <Fragment key={i}>
                  <li className="flex items-start gap-3 text-sm text-ink">
                    <CheckIcon color={p.color} />
                    {f}
                  </li>
                  {/* Pro : « Tout le plan Solo » tout en haut, puis l'éditeur IA. */}
                  {i === 0 && p.id === "pro" && <AiEditorFeature />}
                </Fragment>
              ))}
              {/* Drive, compresseur, scraper : sur la carte Solo seulement
                  (« Tout le plan Solo » / « Tout le plan Pro » les couvrent). */}
              {p.id === "solo" && <UniversalFeatures color={p.color} />}
            </ul>

            {/* Secondary — personalized demo */}
            <Button href={p.demoHref} variant="secondary" fullWidth className="mt-7">
              {t("tarifs.demoPerso")}
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─── Plans comparison table (Gaating-style) ─── */
function CmpCheck() {
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0 bg-primary text-white">
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
        <path d="M20 6 9 17l-5-5" />
      </svg>
    </span>
  );
}

function PlansComparison({ yearly }: { yearly: boolean }) {
  const { t, locale } = useTranslation();
  const U = t("tarifs.cmpUnlimited");

  const groups: { label: string; rows: { label: string; values: (string | boolean)[]; logo?: string }[] }[] = [
    {
      label: t("tarifs.cmpGroupDuplication"),
      rows: [
        { label: t("tarifs.cmpRowDupImages"), values: ["400", U, U] },
        { label: t("tarifs.cmpRowDupVideos"), values: ["300", U, U] },
        { label: t("tarifs.cmpRowExportZip"), values: [true, true, true] },
      ],
    },
    {
      label: t("tarifs.cmpGroupUnicite"),
      rows: [
        { label: t("tarifs.cmpRowMetadata"), values: [true, true, true] },
        { label: t("tarifs.cmpRowSignatureIA"), values: ["200", U, U] },
        { label: t("tarifs.cmpRowVariationIA"), values: [true, true, true] },
      ],
    },
    {
      label: t("tarifs.cmpGroupFormats"),
      rows: [
        { label: t("tarifs.featAiEditor"), logo: "/claude-color.svg", values: [true, true, true] },
        { label: t("tarifs.cmpRowExportRes"), values: ["4K", "4K", "4K"] },
        { label: t("tarifs.cmpRowFormats"), values: [true, true, true] },
        { label: t("tarifs.cmpRowBatch"), values: [true, true, true] },
        { label: t("tarifs.featTexts"), values: [false, true, true] },
        { label: "Fast Edit", values: [false, true, true] },
        { label: t("tarifs.cmpRowPresets"), values: [false, true, true] },
        { label: t("tarifs.featGoogleDrive"), logo: "/app/icons8-google-drive-96.png", values: [true, true, true] },
        { label: t("tarifs.featCompressor"), values: [true, true, true] },
        { label: t("tarifs.cmpRowScraper"), values: [t("tarifs.cmpScraperUsage"), t("tarifs.cmpScraperUsage"), t("tarifs.cmpScraperUsage")] },
        { label: t("tarifs.featApi"), values: [false, true, true] },
        { label: t("tarifs.cmpRowDriveExport"), values: [true, true, true] },
      ],
    },
    {
      label: t("tarifs.cmpGroupTeam"),
      rows: [
        { label: t("tarifs.cmpRowMembers"), values: [false, t("tarifs.cmpMembers3"), t("tarifs.cmpMembers10")] /* clé historique : affiche « 7 membres » */ },
        { label: t("tarifs.cmpRowWorkspaces"), values: [false, "2", "15"] },
        { label: t("tarifs.cmpRowRoles"), values: [false, true, true] },
        { label: t("tarifs.cmpRowAdminView"), values: [false, true, true] },
        { label: t("tarifs.cmpRowDriveFolders"), values: [false, true, true] },
      ],
    },
    {
      label: t("tarifs.cmpGroupSupport"),
      rows: [
        { label: t("tarifs.cmpRowSupportEmail"), values: [true, true, true] },
        { label: t("tarifs.cmpRowSupportTelegram"), values: [true, true, true] },
        { label: t("tarifs.cmpRowSupportPriority"), values: [false, false, true] },
        { label: t("tarifs.cmpRowOnboarding"), values: [false, false, true] },
      ],
    },
  ];

  /* Prix et CTA identiques aux cartes pricing du haut de page */
  const plans = [
    { id: "solo", name: t("tarifs.cmpColSolo"), href: "/register?plan=solo" },
    { id: "pro", name: t("tarifs.cmpColPro"), href: "/register?plan=pro" },
    { id: "agency", name: t("tarifs.cmpColAgency"), href: "/register?plan=agency" },
  ].map((p) => (yearly ? { ...p, href: `${p.href}&billing=yearly` } : p));
  const cols = "grid grid-cols-[minmax(0,1.7fr)_repeat(3,minmax(0,1fr))]";

  const cell = (v: string | boolean) => {
    if (v === true) return <CmpCheck />;
    if (v === false) return <span className="text-ink-muted">—</span>;
    return <span className="text-xs sm:text-sm text-ink font-medium text-center">{v}</span>;
  };

  return (
    <section className="px-6 pt-10 pb-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-10 sm:mb-14">
          <h2 className="text-3xl font-semibold text-ink">
            {t("tarifs.cmpTitle")}
          </h2>
          <p className="text-ink-muted text-sm sm:text-lg mt-4 max-w-xl mx-auto leading-relaxed">
            {t("tarifs.cmpSubtitle")}
          </p>
        </div>

        {/* Bloc sticky façon Tella : nom + prix + CTA par plan, qui suit le scroll.
            top-0 + grand padding haut : le fond blanc monte jusqu'en haut du
            viewport et masque les lignes du tableau qui passent derrière la
            nav flottante (sinon on les voit défiler autour de la pilule). */}
        <div className={`${cols} sticky top-0 z-30 items-end bg-canvas pt-24 sm:pt-28 pb-2`}>
          <div className="py-4 text-sm font-semibold text-ink">{t("tarifs.cmpFeature")}</div>
          {plans.map((p, i) => (
            <div key={i} className="py-4 flex flex-col items-center gap-2 text-center">
              <span className="text-base sm:text-xl font-bold text-ink">{p.name}</span>
              <span className="text-xs sm:text-sm text-ink-muted">
                <span className="font-semibold text-ink">
                  <AnimatedPrice amount={yearly ? YEARLY_NUM[p.id] : MONTHLY_NUM[p.id]} locale={locale} />
                </span>{" "}
                {t("tarifs.perMonth")}
              </span>
              <Button href={p.href} variant={p.id === "pro" ? "primary" : "secondary"} className="mt-1 hidden sm:inline-flex">
                {t("tarifs.commencer")}
              </Button>
            </div>
          ))}
        </div>
        <div className="h-px bg-line" />

        {/* Groups */}
        {groups.map((g, gi) => (
          <div key={gi}>
            <div className="pt-7 pb-1 text-xs font-semibold tracking-[0.15em] uppercase text-ink-muted">{g.label}</div>
            {g.rows.map((row, ri) => (
              <div key={ri} className={`${cols} items-center border-t border-line hover:bg-subtle transition-colors`}>
                <div className="py-4 pr-3 text-xs sm:text-sm text-ink-muted leading-snug flex items-center gap-2">
                  {row.logo && <img src={row.logo} alt="" className="h-4 w-4 object-contain shrink-0" />}
                  {row.label}
                </div>
                {row.values.map((v, vi) => (
                  <div key={vi} className="py-4 flex items-center justify-center">{cell(v)}</div>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

function PricingFAQ() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const pricingFaqs = PRICING_FAQ_KEYS.map((f) => ({ q: t(f.qKey), a: t(f.aKey) }));
  return (
    <section className="relative overflow-hidden">
      {/* Fond discret de section */}
      <div className="absolute inset-0 -z-10 bg-subtle" />

      <div className="px-6 pb-36">
        <div className="max-w-5xl mx-auto pt-20">
          <div className="grid md:grid-cols-[2fr_3fr] gap-16">
            <div className="md:sticky md:top-28 self-start">
              <p className="text-xs font-semibold tracking-[0.15em] uppercase text-primary mb-3">FAQ</p>
              <h2 className="text-3xl font-semibold text-ink">{t("tarifs.faqTitle")}</h2>
              <p className="text-ink-muted text-sm mt-4 leading-relaxed">
                {t("tarifs.faqSubtitle")}
              </p>
            </div>
            <div className="divide-y divide-line">
              {pricingFaqs.map((faq, i) => (
                <div key={i}>
                  <button
                    onClick={() => setOpen(open === i ? null : i)}
                    className="w-full flex items-center justify-between gap-4 py-5 text-left text-sm font-medium text-ink hover:text-ink transition"
                  >
                    <span>{faq.q}</span>
                    <span
                      className="shrink-0 h-6 w-6 rounded-full border border-line flex items-center justify-center text-ink-muted transition-transform"
                      style={{ transform: open === i ? "rotate(45deg)" : "rotate(0deg)" }}
                    >
                      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </button>
                  {open === i && (
                    <div className="pb-5 text-sm text-ink-muted leading-relaxed">{faq.a}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function TarifsPage() {
  const { t, locale } = useTranslation();
  // Annuel par défaut : c'est l'offre qu'on veut mettre en avant.
  const [yearly, setYearly] = useState(true);
  return (
    <div className="lunera min-h-screen bg-canvas text-ink">
      <SmoothScroll />
      <NavPill />
      {/* ── HERO ── */}
      <section className="flex flex-col items-center text-center px-6 pt-36 pb-16 sm:pt-44">
        <h1 className="text-4xl font-semibold text-ink mb-4">
          {t("tarifs.title")}
        </h1>
        <p className="text-ink-muted text-sm sm:text-lg max-w-lg mb-3">
          {t("tarifs.subtitle")}
        </p>
        <p className="text-sm text-ink-muted mb-2">
          {t("tarifs.forCreators")}{" "}
          <span className={G + " font-semibold"}>{t("tarifs.creators")}</span>
          {" "}{t("tarifs.and")}{" "}
          <span className={G + " font-semibold"}>{t("tarifs.agencies")}</span>
        </p>
      </section>

      {/* ── PRICING CARDS ── */}
      <section className="px-6 pb-24">
        <BillingToggle yearly={yearly} onChange={setYearly} />
        <PricingCards yearly={yearly} />

        {/* Comparaison MetaGhost : API Cloud + MCP dès 99 € ici, 199 $ chez MetaGhost. */}
        <ApiMcpCompare lang={locale === "en" ? "en" : "fr"} className="mx-auto mt-10 max-w-3xl" />

        {/* Pastille YouTube — lien vers la vidéo de présentation, flotte doucement */}
        <div className="mt-8 flex justify-center">
          <style>{`
            @keyframes yt-badge-float {
              0%, 100% { transform: translateY(0); }
              50% { transform: translateY(-6px); }
            }
          `}</style>
          <a
            href="https://www.youtube.com/watch?v=FX29sadV_2g"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2.5 rounded-control border border-line bg-surface px-4 py-2 text-sm shadow-1 transition hover:border-line-strong"
            style={{ animation: "yt-badge-float 3.2s ease-in-out infinite" }}
          >
            <Badge variant="accent">{t("tarifs.ytBadgeNew")}</Badge>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" className="shrink-0" fill="#FF0000">
              <path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#FF0000" />
              <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#ffffff" />
            </svg>
            <span className="font-medium text-ink">{t("tarifs.ytBadge")}</span>
          </a>
        </div>

        {/* ── AVIS CLIENTS ── */}
        <TestimonialsMarquee />
      </section>

      {/* ── PLANS COMPARISON ── */}
      <PlansComparison yearly={yearly} />

      {/* ── FAQ ── */}
      <PricingFAQ />

      {/* ── FOOTER ── */}
      <Footer />
    </div>
  );
}
