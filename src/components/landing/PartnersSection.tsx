"use client";

/* ─── « Ils nous font confiance » — entre les agences et les témoignages ───
   Fond bleuté des modules, carte transparente. Une carte large par
   partenaire ; à partir de deux, la grille passe en 2 colonnes.
   Le contenu vient de PARTNERS (partners.ts), jamais écrit en dur ici. */

import Link from "@/components/LocaleLink";
import { SECTION_TITLE, SECTION_TITLE_STYLE, SECTION_LEAD, BLUE } from "@/components/landing/shell";
import { MODULES_BG } from "@/components/landing/Bento";
import { useInViewOnce, useReducedMotion } from "@/components/landing/videoShowcase";
import { PARTNERS, PARTNER_BADGE, type Partner, type HighlightIcon } from "@/components/landing/partners";

const HIGHLIGHT_ICONS: Record<HighlightIcon, React.ReactNode> = {
  link: <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />,
  wallet: <><path d="M4 7a2 2 0 0 1 2-2h12v4" /><path d="M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Z" /><circle cx="16" cy="14" r="1" /></>,
  bot: <><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M4 10h16M9 14.5l2 2 4-4" /></>,
};
/* Filigrane : un voile bleu nuit très léger sur le fond de section. */
const WATERMARK = "rgba(40,50,130,0.07)";

/* Carte claire — page /partners (fond blanc). */
export function PartnerCard({ partner, locale }: { partner: Partner; locale: "fr" | "en" }) {
  const cls = "review-glass group flex h-full flex-col rounded-3xl p-7 transition hover:-translate-y-1";
  const body = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <img src={partner.logo} alt={partner.name} className="h-9 w-auto object-contain" />
        <span className="whitespace-nowrap rounded-full bg-white/80 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#4a4f5c] ring-1 ring-black/[0.06]">
          {PARTNER_BADGE[locale]}
        </span>
      </div>
      <p className="mt-6 flex-1 text-[15px] leading-relaxed text-[#1a1a1a]">{partner.blurb[locale]}</p>
      <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: BLUE }}>
        {partner.cta[locale]}
        <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
      </span>
    </>
  );
  /* Pas de page dédiée chez nous : la carte mène directement au site du partenaire. */
  return partner.href
    ? <Link href={partner.href} className={cls}>{body}</Link>
    : <a href={partner.url} target="_blank" rel="noopener" className={cls}>{body}</a>;
}

/* Carte de la landing : même fond que la section (transparente), bordée d'un
   liseré de verre, pictogramme en filigrane. Tout ce qui concerne le partenaire
   tient DANS sa carte (logo, pitch, points forts, lien) : avec plusieurs
   partenaires côte à côte, une grille de points forts sous les cartes ne
   permettait plus de savoir quel point appartenait à qui. */
function FeaturedPartnerCard({ partner, locale }: { partner: Partner; locale: "fr" | "en" }) {
  const mask = `url("${partner.mark}") center / contain no-repeat`;
  return (
    <a href={partner.url} target="_blank" rel="noopener"
      className="group relative flex h-full flex-col overflow-hidden rounded-[28px] border border-white/60 bg-[rgba(35,40,110,0.08)] p-7 shadow-[inset_1px_1px_0_rgba(255,255,255,0.7)] transition duration-200 ease-out hover:-translate-y-1 hover:border-white/90 sm:p-10">
      {/* Filigrane : coupé par les bords haut et droit de la carte */}
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-[160px] w-[160px] sm:-right-12 sm:-top-12 sm:h-[240px] sm:w-[240px]"
        style={{ background: WATERMARK, WebkitMask: mask, mask }} />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <img src={partner.logo} alt={partner.name} className="h-9 w-auto object-contain sm:h-10" />
        <span className="whitespace-nowrap rounded-full bg-white/70 px-3 py-1 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#4a4f5c] ring-1 ring-black/[0.05]">
          {PARTNER_BADGE[locale]}
        </span>
      </div>

      {/* mb-8 + mt-auto sur les points forts : séparateur et liste calés en bas,
          donc alignés d'une carte à l'autre quel que soit la longueur du pitch. */}
      <p className="relative mb-8 mt-8 text-[17px] leading-relaxed text-[#2a2e38] sm:text-[18px]">
        {partner.pitch[locale]}
      </p>

      {/* Points forts : tuile icône + titre, en 2 colonnes, sous un fin séparateur. */}
      {partner.highlights.length > 0 && (
        <ul className="relative mt-auto grid grid-cols-1 gap-x-4 gap-y-4 border-t border-white/70 pt-7 sm:grid-cols-2">
          {partner.highlights.map((h) => (
            <li key={h.title.en} className="flex items-center gap-3">
              {/* Tuile texturée : dégradé de la pastille de la landing, liseré
                  blanc, reflet en haut et ombre colorée diffuse. */}
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#4a4ad8] shadow-[0_8px_18px_rgba(100,90,240,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-white/80"
                style={{ background: "linear-gradient(135deg,#ffffff 0%,#e9efff 52%,#efe8ff 100%)" }}>
                <svg className="h-[18px] w-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {HIGHLIGHT_ICONS[h.icon]}
                </svg>
              </span>
              <span className="text-[14.5px] font-medium leading-snug text-[#1a1a1a]">{h.title[locale]}</span>
            </li>
          ))}
        </ul>
      )}

      <span className="relative pt-8 text-[15px] font-medium text-[#1a1a1a] underline-offset-4 group-hover:underline">
        {partner.cta[locale]} →
      </span>
    </a>
  );
}

export default function PartnersSection({ locale }: { locale: "fr" | "en" }) {
  const { ref, shown } = useInViewOnce<HTMLDivElement>();
  const reduced = useReducedMotion();
  const on = shown || reduced;
  const several = PARTNERS.length > 1;
  return (
    /* Même fond bleuté que les modules. Passe sous les coins arrondis du bas de
       la section Agences (-mt-12), et s'arrondit à son tour sur les témoignages. */
    <section className="relative z-10 -mt-12 rounded-b-[40px] px-6 pb-20 pt-32 sm:pb-[120px] sm:pt-[168px]" style={{ background: MODULES_BG }}>
      <div className="mx-auto max-w-[1100px]">
        <div className="text-center">
          <h2 className={`mx-auto max-w-2xl ${SECTION_TITLE}`} style={SECTION_TITLE_STYLE}>
            {locale === "en" ? "Backed by the best" : "Ils nous font confiance"}
          </h2>
          <p className={`mx-auto mt-4 max-w-xl ${SECTION_LEAD}`}>
            {locale === "en"
              ? "Trusted names in the creator economy work with DuupFlow."
              : "Les acteurs qui comptent dans l'économie des créateurs travaillent avec DuupFlow."}
          </p>
        </div>
        <div ref={ref} className={`mt-14 grid grid-cols-1 gap-5 ${several ? "md:grid-cols-2" : ""}`}
          style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateY(40px)", transition: "opacity .65s ease-out, transform .95s cubic-bezier(0.16,1,0.3,1)" }}>
          {PARTNERS.map((p) => (
            <FeaturedPartnerCard key={p.key} partner={p} locale={locale} />
          ))}
        </div>
      </div>
    </section>
  );
}
