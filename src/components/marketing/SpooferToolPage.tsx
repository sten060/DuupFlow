// src/components/marketing/SpooferToolPage.tsx
//
// English-only SEO tool pages: /instagram-spoofer and /tiktok-spoofer
// (no /fr version, no hreflang — EN_ONLY in src/lib/i18n/routes.ts).
// Same building blocks as /best-video-spoofer (seo-page-ui.tsx).
//
// Facts (don't add claims that aren't here):
//  • Duplication — help center "video-duplication": metadata (device, date,
//    encoder), "Algorithm priority" = realistic iPhone metadata with a
//    different model per copy, "Country" = consistent city + GPS, "Magic
//    pixel" = invisible noise layer, inaudible audio micro-variations,
//    original resolution/bitrate kept up to 4K and never heavier. Videos up
//    to 120 s, 40 per batch. Quota: Solo 300 videos/month, Pro & Agency
//    unlimited (quota = videos × copies).
//  • Captions + subtitles that vary per copy: Pro and Agency only (beta).
//  • AI Variations: up to 50 visibly different versions per video (AI tokens).
//  • Never promise "undetectable" or "0 % risk".

import Link from "@/components/LocaleLink";
import CtaCallout from "@/components/marketing/CtaCallout";
import SpooferMockup from "@/components/marketing/SpooferMockup";
import {
  ICONS, IconTile, ReachVisual, FileDiff, StepUpload, StepSettings, StepDownload, VariantFan,
} from "@/components/marketing/SpooferVisuals";
import { Badge, Button, Card } from "@/components/ui";
import { GradText } from "@/components/landing/shell";
import { Html, Faq, SeeAlso, JsonLd, duupflowSoftwareJsonLd, faqJsonLd, SITE } from "@/components/marketing/seo-page-ui";

export type Platform = "instagram" | "tiktok";

type Content = {
  slug: string;
  title: string;
  description: string;
  kicker: string;
  h1: string;
  /** Fin du H1, en dégradé de marque. */
  h1Accent: string;
  intro: string;
  problemTitle: string;
  problemLead: string;
  problem: string[];
  problemLinks: string;
  visibleLead: string;
  practices: string[];
  faq: { q: string; a: string }[];
  ctaHref: string;
  seeAlso: { href: string; text: string }[];
};

const A = (href: string, text: string) =>
  `<a href="${href}" class="font-semibold text-primary underline-offset-2 hover:underline">${text}</a>`;

const CHANGES = [
  { icon: ICONS.phone, h: "Device identity", p: "Each copy carries realistic iPhone metadata, with a different model on each copy, as if it had been filmed on another phone." },
  { icon: ICONS.calendar, h: "Date", p: "A new creation date on every copy, so files don't share the same timestamp as the original." },
  { icon: ICONS.pin, h: "Location (GPS)", p: "Pick a country and each copy gets a consistent city and GPS position in its metadata." },
  { icon: ICONS.chip, h: "Re-encoding", p: "Every copy is re-encoded with its own technical parameters, so the file fingerprint no longer matches the original." },
  { icon: ICONS.sparkle, h: "Invisible pixel layer", p: "A light noise layer and micro-adjustments the eye doesn't see, plus inaudible audio micro-variations." },
  { icon: ICONS.hd, h: "Quality kept", p: "The original resolution and bitrate are kept, up to 4K, and a copy is never heavier than the original." },
];

export const CONTENT: Record<Platform, Content> = {
  instagram: {
    slug: "instagram-spoofer",
    title: "Instagram Spoofer — Repost Reels Without Being Flagged | DuupFlow",
    description:
      "Instagram spoofer that turns one Reel into unique copies: new device, date, GPS and encoding, same quality, different captions. Repost on every account.",
    kicker: "Instagram spoofer · Reels",
    h1: "Instagram Spoofer: repost your Reels on ",
    h1Accent: "every account",
    intro:
      "An Instagram spoofer turns one Reel into several unique copies, so you can repost it on other accounts without posting the exact same file. <strong>DuupFlow</strong> gives each copy a new device identity, date, location and encoding, keeps the original quality, and can change the caption and subtitles on every copy so each account shows a different post.",
    problemTitle: "The problem: reposts that get 0 views",
    problemLead:
      "Instagram favours original content. When it sees a video that was already posted without meaningful changes, it can show it to fewer people.",
    problem: [
      "<strong>Same file, same fingerprint.</strong> Posting the exact same video on several accounts, or reposting it on yours, gives Instagram an easy match.",
      "<strong>Reduced reach.</strong> Content treated as unoriginal is shown less in feeds, Explore and recommendations, so views can drop close to zero.",
      "<strong>Account-level impact.</strong> Accounts that mostly repost can see their overall reach shrink, not only one post.",
    ],
    problemLinks: `How the rule works: ${A("/blog/instagram-unoriginal-content-rule", "Instagram's unoriginal content rule")} · How Instagram spots copies: ${A("/blog/instagram-duplicate-content", "Instagram duplicate content")}.`,
    visibleLead:
      "A new file avoids the exact match. But Instagram also looks at what's on screen, so when several accounts post the same Reel, each version should look different too.",
    practices: [
      "<strong>Give each account its own version.</strong> Never post the same file twice.",
      "<strong>Change what people see:</strong> a different caption, hook or subtitles on each copy.",
      "<strong>Space your posts.</strong> Don't publish the same Reel on all your accounts at the same minute.",
      "<strong>Use healthy accounts</strong> and follow Instagram's rules. No tool can guarantee a post will never be limited.",
    ],
    faq: [
      {
        q: "What is an Instagram spoofer?",
        a: "It's a tool that turns one Reel into several unique files. Each copy gets new metadata (device, date, location), a new encoding and invisible changes, so it no longer matches the original file. You use it to repost a Reel on other accounts, or to give a winning Reel a second life.",
      },
      {
        q: "Will Instagram know it's the same video?",
        a: "A spoofed copy is a new file, so it doesn't match the original file or its metadata. Instagram can also compare what's on screen, which is why DuupFlow lets each copy look different too (caption, subtitles, AI variants). No tool can guarantee that a repost will never be limited.",
      },
      {
        q: "Does it reduce the quality of my Reels?",
        a: "No. DuupFlow keeps the original resolution and bitrate, up to 4K, and a copy is never heavier than the original. The invisible changes stay below what the eye can see.",
      },
      {
        q: "Can I post the copies on several Instagram accounts?",
        a: "Yes, that's what it's for: one copy per account. For the best results, give each account a version that also looks different, and don't post them all at the same time.",
      },
      {
        q: "How many copies can I make?",
        a: "Your monthly quota counts videos × copies: 300 a month on Solo (€39), unlimited on Pro (€99) and Agency (€199). Videos can be up to 2 minutes long, 40 per batch. Captions and subtitles that change on every copy are on Pro and Agency.",
      },
    ],
    ctaHref: "/register?utm_source=seo&utm_medium=organic&utm_campaign=instagram_spoofer",
    seeAlso: [
      { href: "/tiktok-spoofer", text: "TikTok spoofer" },
      { href: "/best-video-spoofer", text: "Best video spoofer" },
      { href: "/blog/instagram-unoriginal-content-rule", text: "Instagram unoriginal content rule" },
      { href: "/blog/instagram-duplicate-content", text: "Instagram duplicate content" },
      { href: "/pricing", text: "Pricing" },
    ],
  },
  tiktok: {
    slug: "tiktok-spoofer",
    title: "TikTok Spoofer — Repost Videos Without the Duplicate Flag | DuupFlow",
    description:
      "TikTok spoofer that turns one video into unique copies: new device, date, GPS and encoding, same quality, different captions. Post on every account.",
    kicker: "TikTok spoofer · video",
    h1: "TikTok Spoofer: post the same video on ",
    h1Accent: "every account",
    intro:
      "A TikTok spoofer turns one video into several unique copies, so you can post it on other accounts without uploading the exact same file. <strong>DuupFlow</strong> gives each copy a new device identity, date, location and encoding, keeps the original quality, and can change the caption and subtitles on every copy so each account shows a different video.",
    problemTitle: "The problem: “ineligible for recommendation” and duplicate content",
    problemLead:
      "TikTok doesn't recommend content it sees as unoriginal. A video it recognizes as already published can be kept out of the For You feed.",
    problem: [
      "<strong>“Ineligible for recommendation”.</strong> The video stays on your profile, but TikTok stops showing it to new viewers, so views collapse.",
      "<strong>Duplicated content is a top cause.</strong> The same clip on several accounts, or a repost of a video that already ran, is easy to match.",
      "<strong>It can spread to the account.</strong> Several flagged videos in a row can slow down the whole account for a while.",
    ],
    problemLinks: `What the label means and how to fix it: ${A("/blog/tiktok-ineligible-for-recommendation", "TikTok “ineligible for recommendation”")} · The method: ${A("/blog/repost-tiktok-without-zero-views", "how to repost a TikTok without getting 0 views")}.`,
    visibleLead:
      "A new file avoids the exact match. But TikTok also looks at what's on screen (images, text, subtitles, sound), so each account's version should look different too.",
    practices: [
      "<strong>One version per account.</strong> Never upload the same file twice.",
      "<strong>Change what people see:</strong> a different caption, text style or subtitles on each copy.",
      "<strong>Remove other apps' watermarks</strong> and QR codes before duplicating.",
      "<strong>Space your posts</strong> and follow TikTok's rules. No tool can guarantee a video will never be flagged.",
    ],
    faq: [
      {
        q: "What is a TikTok spoofer?",
        a: "It's a tool that turns one TikTok video into several unique files. Each copy gets new metadata (device, date, location), a new encoding and invisible changes, so it no longer matches the original file. You use it to post the same video on several accounts or to repost a video that already worked.",
      },
      {
        q: "Will it stop “ineligible for recommendation”?",
        a: "It helps with one cause: duplicated or reposted content. It doesn't fix other causes, like a Community Guidelines flag, a low-quality upload or another app's watermark. And because TikTok also looks at what's on screen, each copy should look different too. No tool can guarantee a video won't be flagged.",
      },
      {
        q: "Does it reduce video quality?",
        a: "No. DuupFlow keeps the original resolution and bitrate, up to 4K, and a copy is never heavier than the original. The invisible changes stay below what the eye can see.",
      },
      {
        q: "Can I post the same video on several TikTok accounts?",
        a: "Yes: give each account its own copy, and ideally a version that also looks different (caption, subtitles, framing). Space the posts out rather than publishing everything at the same minute.",
      },
      {
        q: "How many copies can I make?",
        a: "Your monthly quota counts videos × copies: 300 a month on Solo (€39), unlimited on Pro (€99) and Agency (€199). Videos can be up to 2 minutes long, 40 per batch. Captions and subtitles that change on every copy are on Pro and Agency.",
      },
    ],
    ctaHref: "/register?utm_source=seo&utm_medium=organic&utm_campaign=tiktok_spoofer",
    seeAlso: [
      { href: "/instagram-spoofer", text: "Instagram spoofer" },
      { href: "/best-video-spoofer", text: "Best video spoofer" },
      { href: "/blog/tiktok-ineligible-for-recommendation", text: "TikTok ineligible for recommendation" },
      { href: "/blog/repost-tiktok-without-zero-views", text: "Repost a TikTok without 0 views" },
      { href: "/pricing", text: "Pricing" },
    ],
  },
};

export function canonicalFor(platform: Platform) {
  return `/${CONTENT[platform].slug}`;
}

export default function SpooferToolPage({ platform }: { platform: Platform }) {
  const c = CONTENT[platform];
  const url = `${SITE}${canonicalFor(platform)}`;
  const name = platform === "instagram" ? "Instagram" : "TikTok";

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "DuupFlow", item: SITE },
      { "@type": "ListItem", position: 2, name: `${name} spoofer`, item: url },
    ],
  };

  const icon = platform === "instagram" ? "/instagram%20(1)%20copie.png" : "/tik-tok%20copie.png";
  const H2 = "text-3xl font-semibold text-ink";
  const LEAD = "mt-4 text-lg leading-relaxed text-ink-muted";

  return (
    <>
      <JsonLd data={duupflowSoftwareJsonLd(url, c.description)} />
      <JsonLd data={faqJsonLd(c.faq)} />
      <JsonLd data={breadcrumb} />

      <main className="text-ink [&_strong]:font-semibold">
        {/* ── Hero : texte à gauche, duplication animée à droite ── */}
        {/* Le hero remonte sous la nav (fixe) pour que le dégradé parte du haut de l'écran, sans coupure. */}
        <section className="relative -mt-24 overflow-hidden px-6 pb-16 pt-32 sm:-mt-28 sm:pt-36 md:pb-24">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[680px] bg-gradient-to-b from-primary/10 via-accent/5 to-transparent" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-14">
            <div>
              <Badge variant="primary" icon={<img src={icon} alt="" className="h-3.5 w-3.5" />}>{c.kicker}</Badge>
              <h1 className="mt-6 text-4xl font-semibold leading-tight text-ink">
                {c.h1}<GradText>{c.h1Accent}</GradText>
              </h1>
              <p className="mt-6 text-lg leading-relaxed text-ink-muted">
                <Html html={c.intro} />
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button href={c.ctaHref} variant="special">Create your account</Button>
                <Button href="#how-it-works" variant="secondary">See how it works</Button>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-muted">
                {["Same quality, up to 4K", "Videos up to 2 minutes", "ZIP or Google Drive"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5">
                    <span className="text-success [&_svg]:h-4 [&_svg]:w-4">{ICONS.check}</span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <SpooferMockup platform={platform} />
          </div>
        </section>

        {/* ── Le problème ── */}
        <section id="problem" className="scroll-mt-28 border-y border-line bg-subtle px-6 py-16 md:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <div>
              <Badge variant="danger">Why reposts flop</Badge>
              <h2 className={`mt-5 ${H2}`}>{c.problemTitle}</h2>
              <p className={LEAD}>{c.problemLead}</p>
              <ul className="mt-8 space-y-5">
                {c.problem.map((it, i) => (
                  <li key={i} className="flex gap-4">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-danger/10 text-danger [&_svg]:h-4 [&_svg]:w-4">{ICONS.alert}</span>
                    <p className="text-base leading-relaxed text-ink-muted"><Html html={it} /></p>
                  </li>
                ))}
              </ul>
              <p className="mt-8 text-sm leading-relaxed text-ink-muted">
                <Html html={c.problemLinks} />
              </p>
            </div>
            <ReachVisual platform={platform} />
          </div>
        </section>

        {/* ── Ce qui change dans chaque copie ── */}
        <section id="what-changes" className="scroll-mt-28 px-6 py-16 md:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="primary">Inside every copy</Badge>
              <h2 className={`mt-5 ${H2}`}>What DuupFlow <GradText>changes</GradText> in each copy</h2>
              <p className={LEAD}>Your edit, sound and picture stay the same. What changes is everything that tells a platform two files are identical.</p>
            </div>
            <div className="mt-14 grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
              <FileDiff />
              <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
                {CHANGES.map((r) => (
                  <div key={r.h}>
                    <IconTile icon={r.icon} tone={r.h === "Quality kept" ? "success" : "primary"} />
                    <h3 className="mt-3 text-base font-semibold text-ink">{r.h}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{r.p}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Comment ça marche ── */}
        <section id="how-it-works" className="scroll-mt-28 border-y border-line bg-subtle px-6 py-16 md:py-24">
          <div className="mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="primary">3 steps</Badge>
              <h2 className={`mt-5 ${H2}`}>How it works</h2>
              <p className={LEAD}>From one finished video to a copy for every account, in a few minutes.</p>
            </div>
            <div className="mt-12 grid gap-6 md:grid-cols-3">
              {[
                { v: <StepUpload platform={platform} />, h: "Upload your video", p: `Drop the finished ${name} video or import it from Google Drive. No raw footage needed.` },
                { v: <StepSettings />, h: "Choose your copies", p: "Pick how many copies you want and an intensity. Turn on captions and subtitles to make each copy look different." },
                { v: <StepDownload />, h: "Download and post", p: "Get your copies as a ZIP or in Google Drive, then post one copy per account with your usual tools." },
              ].map((st, i) => (
                <Card key={st.h} padding="none" className="flex flex-col p-5">
                  {st.v}
                  <div className="mt-5 flex items-center gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-pill bg-primary text-sm font-semibold text-white">{i + 1}</span>
                    <h3 className="text-lg font-semibold text-ink">{st.h}</h3>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{st.p}</p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* ── Variantes visibles ── */}
        <section id="visible-variants" className="scroll-mt-28 px-6 py-16 md:py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
            <VariantFan platform={platform} />
            <div>
              <Badge variant="accent">Visible variants</Badge>
              <h2 className={`mt-5 ${H2}`}>A <GradText>different post</GradText> on each account</h2>
              <p className={LEAD}>{c.visibleLead}</p>
              <ul className="mt-8 space-y-5">
                {[
                  { icon: ICONS.layers, h: "Captions that change on every copy", p: "Add your text and let each copy get its own combination of fonts and colours (Pro and Agency)." },
                  { icon: ICONS.sparkle, h: "Automatic subtitles", p: "The voice written on screen, with a different style on each copy: karaoke, word by word…" },
                  { icon: ICONS.phone, h: "AI Variations", p: "Up to 50 versions of one video with a rewritten caption, a new style, framing, speed and colours." },
                ].map((r) => (
                  <li key={r.h} className="flex gap-4">
                    <IconTile icon={r.icon} tone="accent" />
                    <div>
                      <h3 className="text-base font-semibold text-ink">{r.h}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-ink-muted">{r.p}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Bonnes pratiques */}
          <Card className="mx-auto mt-16 max-w-6xl" padding="lg">
            <h3 className="text-xl font-semibold text-ink">Good practices when you repost</h3>
            <ul className="mt-6 grid gap-x-10 gap-y-4 md:grid-cols-2">
              {c.practices.map((it, i) => (
                <li key={i} className="flex gap-3 text-base leading-relaxed text-ink-muted">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-pill bg-success/10 text-success [&_svg]:h-3.5 [&_svg]:w-3.5">{ICONS.check}</span>
                  <Html html={it} />
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <div className="border-t border-line bg-subtle">
          <Faq items={c.faq} />
        </div>

        {/* ── CTA final ── */}
        <section className="px-6 pb-16 pt-16 md:pb-24">
          <div className="mx-auto max-w-3xl">
            <CtaCallout title="Make your next repost unique." text="Plans start at €39/month." button="Create your account" href={c.ctaHref} />
            <SeeAlso links={c.seeAlso} />
            <p className="mt-6 text-center text-sm text-ink-muted">
              <Link href="/" className="font-medium text-primary hover:underline">DuupFlow home</Link>
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
