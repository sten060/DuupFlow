"use client";

/* ─── « Ils nous font confiance » — entre les agences et les témoignages ───
   Fond bleuté des modules, carte transparente. Une carte large par
   partenaire ; à partir de deux, la grille passe en 2 colonnes.
   Le contenu vient de PARTNERS (src/data/partners.ts), jamais écrit en dur ici. */

import Link from "@/components/LocaleLink";
import { SECTION_TITLE, SECTION_LEAD } from "@/components/landing/shell";
import { Badge, Button, Card, cardClasses } from "@/components/ui";
import { MODULES_BG } from "@/components/landing/Bento";
import { useInViewOnce, useReducedMotion } from "@/components/landing/videoShowcase";
import { PARTNERS, PARTNER_BADGE, type Partner, type HighlightIcon } from "@/data/partners";

const HIGHLIGHT_ICONS: Record<HighlightIcon, React.ReactNode> = {
  link: <path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1" />,
  wallet: <><path d="M4 7a2 2 0 0 1 2-2h12v4" /><path d="M4 7v10a2 2 0 0 0 2 2h14V9H6a2 2 0 0 1-2-2Z" /><circle cx="16" cy="14" r="1" /></>,
  bot: <><rect x="4" y="8" width="16" height="11" rx="3" /><path d="M12 4v4M9 13h.01M15 13h.01" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6" /></>,
  calendar: <><rect x="4" y="5" width="16" height="15" rx="2.5" /><path d="M8 3v4M16 3v4M4 10h16M9 14.5l2 2 4-4" /></>,
};
/* Filigrane : un voile très léger (token ink) sur le fond de section. */
const WATERMARK = "rgb(var(--ds-ink-rgb) / 0.06)";

/* Carte de la page /partners (design system) : logo, nom, catégorie, une
   ligne, puis deux liens — l'article « X x DuupFlow » et le site du partenaire.
   La carte elle-même n'est pas cliquable : deux destinations = deux liens. */
export function PartnerCard({ partner, locale }: { partner: Partner; locale: "fr" | "en" }) {
  const en = locale === "en";
  return (
    <Card as="article" padding="lg" className="flex h-full flex-col">
      {/* Pastille AU-DESSUS du logo : côte à côte, un logo large (Dropp)
          poussait la pastille hors de la carte. */}
      <Badge variant="primary" className="self-start">{PARTNER_BADGE[locale]}</Badge>
      <img src={partner.logo} alt="" className="mt-5 h-9 w-auto max-w-full self-start object-contain" />
      <h3 className="mt-6 text-xl font-semibold text-ink">{partner.name}</h3>
      <p className="mt-1 text-xs font-medium uppercase tracking-wide text-ink-muted">{partner.category[locale]}</p>
      <p className="mt-3 flex-1 text-base leading-relaxed text-ink-muted">{partner.blurb[locale]}</p>
      <div className="mt-6 flex flex-wrap gap-2">
        {partner.article && (
          <Button href={`/blog/${partner.article.slug}`} variant="primary">
            {en ? "Read the article" : "Lire l'article"}
          </Button>
        )}
        <Button href={partner.url} external variant="secondary">
          {en ? `Visit ${partner.name}` : `Site de ${partner.name}`}
        </Button>
      </div>
    </Card>
  );
}

/* Carte de la landing : même fond que la section (transparente), bordée d'un
   liseré de verre, pictogramme en filigrane. Tout ce qui concerne le partenaire
   tient DANS sa carte (logo, pitch, points forts, lien) : avec plusieurs
   partenaires côte à côte, une grille de points forts sous les cartes ne
   permettait plus de savoir quel point appartenait à qui. */
/* wide : carte seule sur sa ligne (nombre impair de partenaires) → elle prend
   toute la largeur et ses points forts passent sur 4 colonnes. */
function FeaturedPartnerCard({ partner, locale, wide = false }: { partner: Partner; locale: "fr" | "en"; wide?: boolean }) {
  const mask = `url("${partner.mark}") center / contain no-repeat`;
  return (
    <a href={partner.url} target="_blank" rel="noopener"
      className={`group relative flex h-full flex-col overflow-hidden ${wide ? "md:col-span-2" : ""} ${cardClasses({ variant: "glass", padding: "lg", interactive: true })}`}>
      {/* Filigrane : coupé par les bords haut et droit de la carte */}
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-[160px] w-[160px] sm:-right-12 sm:-top-12 sm:h-[240px] sm:w-[240px]"
        style={{ background: WATERMARK, WebkitMask: mask, mask }} />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <img src={partner.logo} alt={partner.name} className="h-9 w-auto object-contain sm:h-10" />
        <Badge variant="primary">{PARTNER_BADGE[locale]}</Badge>
      </div>

      {/* mb-8 + mt-auto sur les points forts : séparateur et liste calés en bas,
          donc alignés d'une carte à l'autre quel que soit la longueur du pitch. */}
      <p className="relative mb-8 mt-8 text-lg leading-relaxed text-ink">
        {partner.pitch[locale]}
      </p>

      {/* Points forts : tuile icône + titre, en 2 colonnes, sous un fin séparateur. */}
      {partner.highlights.length > 0 && (
        <ul className={`relative mt-auto grid grid-cols-1 gap-x-4 gap-y-4 border-t border-line pt-7 sm:grid-cols-2 ${wide ? "lg:grid-cols-4" : ""}`}>
          {partner.highlights.map((h) => (
            <li key={h.title.en} className="flex items-center gap-3">
              {/* Tuile icône : fond primary léger (tokens). */}
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-primary/10 text-primary">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  {HIGHLIGHT_ICONS[h.icon]}
                </svg>
              </span>
              <span className="text-sm font-medium leading-snug text-ink">{h.title[locale]}</span>
            </li>
          ))}
        </ul>
      )}

      <span className="relative pt-8 text-base font-medium text-ink underline-offset-4 group-hover:underline">
        {partner.cta[locale]}
      </span>
    </a>
  );
}

export default function PartnersSection({ locale }: { locale: "fr" | "en" }) {
  const { ref, shown } = useInViewOnce<HTMLDivElement>();
  const reduced = useReducedMotion();
  const on = shown || reduced;
  const list = PARTNERS.filter((p) => p.onLanding !== false);
  const several = list.length > 1;
  return (
    /* Même fond bleuté que les modules. Passe sous les coins arrondis du bas de
       la section Agences (-mt-12), et s'arrondit à son tour sur les témoignages. */
    <section className="relative z-10 -mt-12 rounded-b-card px-6 pb-20 pt-32 sm:pb-[120px] sm:pt-[168px]" style={{ background: MODULES_BG }}>
      <div className="mx-auto max-w-[1100px]">
        <div className="text-center">
          <h2 className={`mx-auto max-w-2xl ${SECTION_TITLE}`}>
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
          {list.map((p, i) => (
            <FeaturedPartnerCard key={p.key} partner={p} locale={locale}
              wide={several && list.length % 2 === 1 && i === list.length - 1} />
          ))}
        </div>
      </div>
    </section>
  );
}
