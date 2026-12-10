"use client";

// Page partenaire DuupFlow × Dropp — design system (docs/design-system.md), même chrome que /partners.
// Le système en 3 étapes : trafic (DuupFlow) → audience (Telegram) → paiement (Dropp).

import Link from "@/components/LocaleLink";
import { useTranslation } from "@/lib/i18n/context";
import { NavPill, Footer, SmoothScroll, Brand } from "@/components/landing/shell";
import { Badge, Button, Card } from "@/components/ui";
import { PARTNERS } from "@/data/partners";

/* ID de la vidéo YouTube de présentation (ex. "dQw4w9WgXcQ").
   Vide → le bloc vidéo n'est pas affiché. */
const DROPP_YOUTUBE_ID = "";

const DROPP = PARTNERS.find((p) => p.key === "dropp")!;
const DROPP_URL = DROPP.url;

const STEPS = [
  {
    who: "DuupFlow",
    title: { en: "High-volume traffic", fr: "Du trafic en volume" },
    desc: {
      en: "1 video of your model → dozens of unique reels, one per Instagram account.",
      fr: "1 vidéo de ta modèle → des dizaines de reels uniques, un par compte Instagram.",
    },
  },
  {
    who: "Telegram",
    title: { en: "An audience you own", fr: "Une audience à toi" },
    desc: {
      en: "Every reel points to your Telegram channel. If an account gets banned, you lose no one.",
      fr: "Chaque reel renvoie vers ton canal Telegram. Si un compte saute, tu ne perds personne.",
    },
  },
  {
    who: "Dropp",
    title: { en: "Get paid without friction", fr: "Encaisse sans friction" },
    desc: {
      en: "Fans pay directly inside Telegram. Fewer steps, more sales.",
      fr: "Le fan paie directement dans Telegram. Moins d'étapes, plus de ventes.",
    },
    featured: true,
  },
] as const;

export default function DroppPartnerPage() {
  const { locale } = useTranslation();
  const l = locale === "en" ? "en" : "fr";
  const en = l === "en";

  return (
    <div className="lunera min-h-screen bg-canvas text-ink">
      <SmoothScroll />
      <NavPill />

      <section className="relative overflow-hidden px-6 pb-24 pt-36 sm:pt-44">

        <div className="relative mx-auto max-w-5xl">
          <Link href="/partners" className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink">
            ← {en ? "Partners" : "Partenaires"}
          </Link>

          {/* Hero — logos côte à côte */}
          <div className="text-center">
            <Badge variant="primary">{en ? "Official partner" : "Partenaire officiel"}</Badge>
            <div className="mt-8 flex items-center justify-center gap-4 sm:gap-6">
              <span className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight sm:text-3xl">
                <img src="/logo-mark.png" alt="" className="h-9 w-9 object-contain sm:h-10 sm:w-10" />
                <Brand />
              </span>
              <span aria-hidden className="text-2xl font-normal text-ink-muted">×</span>
              <img src="/partner-logos/dropp.svg" alt="Dropp" className="h-9 w-auto object-contain sm:h-10" />
            </div>
            <h1 className="mx-auto mt-8 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-ink">
              {en
                ? "The complete system to monetize your model, from reel to payment."
                : "Le système complet pour monétiser ta modèle, du reel au paiement."}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-ink-muted">
              {en
                ? "High-volume Instagram traffic, an audience you own on Telegram, sales without friction."
                : "Trafic Instagram en volume, audience sur Telegram, ventes encaissées sans friction."}
            </p>
          </div>

          {/* Le rôle de chacun : DuupFlow d'abord (le trafic), puis Dropp (la
              conversion). Ordre voulu par Sten : on présente DuupFlow avant le
              partenaire, puis la transition logique de l'un vers l'autre. */}
          <div className="mt-14 grid items-stretch gap-5 md:grid-cols-[1fr_auto_1fr]">
            <Card variant="featured" padding="lg">
              <Badge variant="primary">{en ? "1 · Traffic" : "1 · Le trafic"}</Badge>
              <h2 className="mt-4 text-xl font-semibold text-ink">DuupFlow</h2>
              <p className="mt-2 text-base leading-relaxed text-ink-muted">
                {en
                  ? "One video of your model becomes dozens of unique copies, one per Instagram or TikTok account. More accounts, more posts, more visits."
                  : "Une vidéo de ta modèle devient des dizaines de copies uniques, une par compte Instagram ou TikTok. Plus de comptes, plus de posts, plus de visites."}
              </p>
            </Card>
            <div aria-hidden className="flex items-center justify-center text-2xl text-ink-muted md:px-1">
              <span className="md:hidden">↓</span>
              <span className="hidden md:inline">→</span>
            </div>
            <Card padding="lg">
              <Badge variant="accent">{en ? "2 · Conversion" : "2 · La conversion"}</Badge>
              <h2 className="mt-4 text-xl font-semibold text-ink">Dropp</h2>
              <p className="mt-2 text-base leading-relaxed text-ink-muted">
                {en
                  ? "A visit earns nothing until it is converted. Dropp takes over: the fan pays right inside Telegram, without leaving the conversation."
                  : "Une visite ne rapporte rien tant qu'elle n'est pas convertie. Dropp prend le relais : le fan paie directement dans Telegram, sans quitter la conversation."}
              </p>
            </Card>
          </div>
          <p className="mx-auto mt-6 max-w-2xl text-center text-base text-ink-muted">
            {en
              ? <><strong className="font-semibold text-ink">DuupFlow brings the traffic, Dropp turns it into sales.</strong> Here is the full system, step by step.</>
              : <><strong className="font-semibold text-ink">DuupFlow amène le trafic, Dropp le transforme en ventes.</strong> Voici le système complet, étape par étape.</>}
          </p>

          {/* 3 étapes */}
          <div className="mt-14 grid gap-5 md:grid-cols-3">
            {STEPS.map((s, i) => {
              const featured = "featured" in s && s.featured;
              return (
                <Card key={s.who} variant={featured ? "featured" : "default"} padding="lg" className="flex flex-col">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-pill bg-primary text-sm font-semibold text-white">
                      {i + 1}
                    </span>
                    <span className={`text-xs font-semibold uppercase tracking-[0.1em] text-ink-muted`}>{s.who}</span>
                  </div>
                  <h2 className="mt-5 text-xl font-semibold text-ink">{s.title[l]}</h2>
                  <p className="mt-2 text-base leading-relaxed text-ink-muted">{s.desc[l]}</p>
                </Card>
              );
            })}
          </div>

          {/* Vidéo de présentation — seulement si un ID est renseigné */}
          {DROPP_YOUTUBE_ID && (
            <div className="mt-14 overflow-hidden rounded-card border border-line shadow-1">
              <div className="relative aspect-video w-full">
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${DROPP_YOUTUBE_ID}`}
                  title="DuupFlow × Dropp"
                  className="absolute inset-0 h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
            </div>
          )}

          {/* CTA */}
          <div className="mt-14 text-center">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button href="/register" variant="special">
                {en ? "Try DuupFlow" : "Essayer DuupFlow"}
              </Button>
              <Button href={DROPP_URL} external variant="secondary">
                {en ? "Discover Dropp" : "Découvrir Dropp"}
              </Button>
            </div>
            <div className="mt-5">
              <Link href={`/blog/${DROPP.article?.slug ?? ""}`} className="text-sm font-medium text-primary hover:underline">
                {en ? "Read the article: Dropp x DuupFlow" : "Lire l'article : Dropp x DuupFlow"}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
