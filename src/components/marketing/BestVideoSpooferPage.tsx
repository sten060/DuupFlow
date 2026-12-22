// src/components/marketing/BestVideoSpooferPage.tsx
//
// English-only SEO / LLM page: /best-video-spoofer (no /fr version, no
// hreflang — the /fr URL 301s here, see EN_ONLY in src/lib/i18n/routes.ts).
// Targets the "video spoofer" questions tracked in LLM Pulse.
//
// Facts:
//  • DuupFlow — src/lib/plans.ts + pricing page: Solo €39 (300 video copies /
//    month), Pro €99 (unlimited), Agency €199. Caption + subtitle blocks are
//    Pro and Agency only (commit 66ac37b). AI Variations: up to 50 versions
//    per video (src/lib/ai-dup/config.ts), uses AI tokens.
//  • MetaGhost — metaghost.io (home + pricing + FAQ), checked 2026-12-08.
//  • Reeep — reeep.it (home + pricing + FAQ), checked 2026-12-08.
//  • Duplyfi — duplyfi.com (home + pricing + FAQ), checked 2026-12-08.
// Anything not stated on those sites is written "Not publicly listed".
// Re-check competitor facts before editing them.

import Link from "@/components/LocaleLink";
import CtaCallout from "@/components/marketing/CtaCallout";
import ApiMcpCompare from "@/components/marketing/ApiMcpCompare";
import { Card } from "@/components/ui";
import {
  Kicker, SectionHead, Html, Section, Bullets, CompareTable, ToolCard, Faq, SeeAlso,
  JsonLd, duupflowSoftwareJsonLd, faqJsonLd, SITE,
} from "@/components/marketing/seo-page-ui";

export const SLUG = "best-video-spoofer";
export const CANONICAL = `/${SLUG}`;
export const CHECKED = "December 2026";

export const META = {
  title: "Best Video Spoofer for Instagram & TikTok (2026)",
  description:
    "A video spoofer turns one video into unique files you can repost. DuupFlow, MetaGhost, Reeep and Duplyfi compared: price, changes, limits.",
};

export const SHORT_ANSWER =
  "A video spoofer turns one video into several unique files, with new metadata, a new encoding and small visual changes, so you can post the same content on many accounts. You need one because Instagram and TikTok can spot identical reposts and limit their reach, often to almost zero views. <strong>DuupFlow</strong> is the best fit for agencies and multi-account teams, because it also changes the caption and subtitles on every copy. <strong>MetaGhost</strong> suits people who want a desktop app with deep metadata control, <strong>Reeep</strong> suits one Instagram account testing trial reels, and <strong>Duplyfi</strong> is the cheapest option with unlimited copies on your own computer.";

const FAQ = [
  {
    q: "What is a video spoofer?",
    a: "A video spoofer is a tool that turns one video into several unique files. It rewrites the metadata (device, date, encoder), re-encodes the video and adds small changes the eye doesn't notice, so each copy no longer matches the original file. People use it to post the same content on several accounts or to repost a video that already worked.",
  },
  {
    q: "Does it reduce quality?",
    a: "It shouldn't, but it depends on the tool. DuupFlow keeps the original resolution and bitrate, up to 4K, and a copy is never heavier than the original. The invisible changes are kept below what the eye can see. Visible changes, like a new caption or subtitles, only happen if you turn them on.",
  },
  {
    q: "Which platforms does a video spoofer work for?",
    a: "The output is a normal video file (MP4 or MOV), so you can post it anywhere: Instagram Reels, TikTok, YouTube Shorts, Facebook, Snapchat or X. Each platform has its own rules on original content, so check the Instagram and TikTok guides linked on this page.",
  },
  {
    q: "Is it safe for my accounts?",
    a: "No tool can guarantee that an account will never be restricted. Spoofing only changes the file. Instagram and TikTok also judge whether content looks original, so the safest approach is to make each copy visibly different (caption, hook, subtitles), post at a normal pace, use healthy accounts and follow each platform's rules.",
  },
  {
    q: "How many copies can I make?",
    a: "It depends on the tool and the plan. With DuupFlow, you choose the number of copies per video; your monthly quota counts videos × copies: 300 a month on Solo (€39), unlimited on Pro (€99) and Agency (€199). AI Variations can create up to 50 visibly different versions of one video. Other tools' limits are in the table above.",
  },
  {
    q: "What is the cheapest video spoofer with unlimited variations?",
    a: "Among the tools compared here, Duplyfi has the lowest price with no copy limit: $49.99/month for up to 999 copies per video and unlimited runs, on a desktop app. Reeep is cheaper (€23.99/month) but capped at 300 variants a month. DuupFlow is unlimited on its Pro plan (€99/month); its Solo plan (€39/month) includes 300 video copies a month. MetaGhost includes unlimited basic spoofing from $99/month.",
  },
  {
    q: "How do I change a video's fingerprint before uploading it to TikTok?",
    a: "Use a video spoofer. It rewrites the metadata (device, date, encoder), re-encodes the file and adds small visual changes, so the new file no longer matches the original. With DuupFlow, you upload your finished video, choose how many copies you want and download them as a ZIP. Each copy is a different file.",
  },
  {
    q: "What's the best app to make a video unique before reposting it on another account?",
    a: "For one account at a time, any of the tools above will do. If you repost on many accounts, pick a tool that changes more than the file: DuupFlow can also give each copy its own caption and subtitles, so every account gets a version that looks different, not only a file that is technically different.",
  },
  {
    q: "Does Instagram detect reposted videos?",
    a: "Yes. Instagram has said it favours original content and can reduce the reach of reposted videos that have no meaningful changes. A spoofed file avoids the exact-duplicate match, and visible changes like a new caption or subtitles make each repost look like a new post.",
  },
  {
    q: "Does a video spoofer work on videos that are already edited?",
    a: "Yes. DuupFlow, MetaGhost, Reeep and Duplyfi all take a finished video as input. You don't need the raw footage.",
  },
];

/* ─────────────────────────── Page ─────────────────────────── */

export default function BestVideoSpooferPage() {
  const url = `${SITE}${CANONICAL}`;

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "DuupFlow", item: SITE },
      { "@type": "ListItem", position: 2, name: "Best video spoofer", item: url },
    ],
  };

  return (
    <>
      <JsonLd data={duupflowSoftwareJsonLd(url, META.description)} />
      <JsonLd data={faqJsonLd(FAQ)} />
      <JsonLd data={breadcrumb} />

      <main className="text-ink [&_strong]:font-semibold">
        {/* ── Hero + direct answer ── */}
        <section className="px-6 pt-6 pb-12 md:pb-16">
          <div className="mx-auto max-w-4xl text-center">
            <div className="mb-6 flex justify-center">
              <Kicker>Video spoofer comparison · updated {CHECKED}</Kicker>
            </div>
            <h1 className="mx-auto max-w-3xl text-4xl font-semibold">
              Best Video Spoofer for Instagram &amp; TikTok in 2026
            </h1>
          </div>
          {/* Above the fold : l'avantage API/MCP en un coup d'œil. */}
          <ApiMcpCompare lang="en" className="mx-auto mt-8 max-w-3xl" />
          <div className="mx-auto mt-10 max-w-3xl">
            <p className="text-lg leading-relaxed text-ink-muted md:text-xl">
              <Html html={SHORT_ANSWER} />
            </p>
            <CtaCallout
              className="mt-10"
              title="Posting on many accounts?"
              text="Turn one finished video into unique copies, each with its own caption and subtitles."
              button="Try DuupFlow"
            />
          </div>
        </section>

        {/* ── Comparison table ── */}
        <Section>
          <SectionHead
            title="Video spoofers compared"
            lead="Four tools that make a video unique before you repost it. Prices are the starting monthly price shown on each tool's own website."
          />
          <CompareTable
            head={["Tool", "Starting price", "What it changes", "Unlimited variations", "Already-edited videos", "Best for"]}
            rows={[
              [
                "DuupFlow",
                "€39/month (Solo)",
                "Metadata, re-encoding, invisible visual changes. Caption and subtitles on every copy (Pro and Agency). AI variants with a new hook, style and framing",
                "Yes on Pro (€99/month). Solo: 300 video copies/month",
                "Yes",
                "Agencies and teams posting on many accounts and platforms",
              ],
              [
                "MetaGhost",
                "$99/month (Pro)",
                "Metadata (40+ EXIF fields, iPhone profiles), pixel, geometric, timing and audio changes, optional adversarial AI. AI subtitles (credits)",
                "Yes, basic local spoofing is unlimited on every plan",
                "Yes",
                "Users who want a desktop app (Windows, macOS) with deep metadata control",
              ],
              [
                "Reeep",
                "€23.99/month (Créateur)",
                "On-screen hook, colour grading and metadata on each variant",
                "No: 300 variants/month, up to 10 per video",
                "Yes (videos up to 3 minutes)",
                "One Instagram account testing trial reels",
              ],
              [
                "Duplyfi",
                "$49.99/month (Starter)",
                "Metadata stripped, random file names, 38 video and audio effects, re-encoding to H.264/AAC",
                "Yes: up to 999 copies per video per run, unlimited runs",
                "Yes",
                "One operator who wants low-cost local processing",
              ],
            ]}
            note={`Competitor information from metaghost.io, reeep.it and duplyfi.com, checked in ${CHECKED}. Features and prices may change.`}
          />
        </Section>

        {/* ── One section per tool ── */}
        <Section>
          <SectionHead title="The tools, one by one" lead="Strengths, limits and who each tool is for. Facts only." />
          <div className="space-y-6">
            <ToolCard
              highlight
              name="1. DuupFlow"
              tagline="A web app that duplicates a finished video into unique copies, then varies what viewers see on each one."
              strengths={[
                "<strong>File-level uniqueness:</strong> new metadata, re-encoding and invisible visual changes on every copy.",
                "<strong>Visible variation:</strong> a different caption and subtitles on each copy (Pro and Agency), and AI variants with a new hook, style and framing (up to 50 per video).",
                "<strong>Works in the browser:</strong> nothing to install, works on Mac and Windows.",
                "<strong>Built for teams:</strong> creator workspaces, manager and VA roles, Google Drive import and export.",
              ]}
              limits={[
                "Unlimited copies start on Pro (€99/month). Solo includes 300 video copies a month.",
                "Caption and subtitle blocks are on Pro and Agency only.",
                "It does not publish for you: you post the files with your usual tools.",
              ]}
              forWho="agencies and teams that post the same content on many accounts and platforms."
            />
            <ToolCard
              name="2. MetaGhost"
              tagline="A desktop app (Windows and macOS) that spoofs videos and images, with extra AI tools."
              strengths={[
                "<strong>Deep metadata:</strong> 40+ EXIF fields and iPhone 16, 17 and 18 Pro device profiles.",
                "<strong>Many transformations:</strong> pixel, geometric, timing and audio changes, plus optional adversarial AI.",
                "<strong>Unlimited basic spoofing</strong> on every plan, processed on your computer.",
                "<strong>Extra tools:</strong> Short Maker, Template Cloner, AI subtitles and a SynthID remover (AI tools use credits).",
              ]}
              limits={[
                "Starts at $99/month. Monthly billing only, according to its pricing page.",
                "No free trial publicly listed.",
                "Team seats are shared (2 on Pro, extra seats $19/month). Separate workspaces per creator are not publicly listed.",
              ]}
              forWho="people who want a desktop app with full control over metadata and transformations."
            />
            <ToolCard
              name="3. Reeep"
              tagline="A tool built around Instagram trial reels: it creates variants of a video, posts the ones you approve and tracks their stats."
              strengths={[
                "<strong>Publishes for you</strong> through Instagram's official API, after you confirm (up to 10 trial reels per 24 h).",
                "<strong>Stats per variant:</strong> views, accounts reached and shares, so you see which version wins.",
                "<strong>Hook testing:</strong> each variant can carry a different on-screen hook.",
                "<strong>Low entry price:</strong> €23.99/month.",
              ]}
              limits={[
                "300 variants a month and up to 10 per video on the Créateur plan.",
                "Variants are published as trial reels on Instagram only.",
                "Videos up to 3 minutes. No free trial. An Agency plan (€99.99/month) is marked as coming soon.",
              ]}
              forWho="a creator who runs one Instagram account and wants trial reels posted and measured."
            />
            <ToolCard
              name="4. Duplyfi"
              tagline="A desktop app (Windows, macOS, Linux) that makes hundreds of unique copies locally."
              strengths={[
                "<strong>High volume:</strong> up to 999 copies per video per run, with unlimited runs on every plan.",
                "<strong>Local processing:</strong> source files never leave your computer.",
                "<strong>Many effects:</strong> 23 video and 15 audio effects, plus image effects.",
                "<strong>Free trial:</strong> 3 days on 1 device, no card required.",
              ]}
              limits={[
                "Speed depends on your computer's hardware.",
                "One device on Starter. 3 devices on Pro ($99.99/month), 10 on Agency ($199.99/month).",
                "Caption or subtitle variation per copy is not publicly listed.",
              ]}
              forWho="one operator who wants unlimited copies at a low price, on their own machine."
            />
          </div>
        </Section>

        {/* ── What makes DuupFlow different ── */}
        <Section>
          <SectionHead
            title="What makes DuupFlow different"
            lead="Most spoofers only change the file. DuupFlow changes the file and what people see."
          />
          <div className="grid gap-5 md:grid-cols-2">
            {[
              { h: "Invisible changes", p: "Every copy gets new metadata, a new encoding and small visual changes that the eye does not notice. Platforms see a new file." },
              { h: "Visible changes", p: "Each copy can also get its own caption, style and subtitles (Pro and Agency). Two accounts posting the same video show two different posts." },
              { h: "AI variants", p: "In Variations mode, DuupFlow creates up to 50 versions of one video with a rewritten caption, a new style, framing, speed and colours." },
              { h: "Works on finished videos", p: "No raw footage needed. Upload the edited video you already posted, and get the copies back as a ZIP or in Google Drive." },
            ].map((r, i) => (
              <Card key={i} variant="subtle">
                <h3 className="mb-2 flex items-baseline gap-2.5 text-lg font-bold text-ink">
                  <span className="text-primary">{i + 1}.</span>
                  {r.h}
                </h3>
                <p className="text-base leading-relaxed text-ink-muted">{r.p}</p>
              </Card>
            ))}
          </div>
          <CtaCallout className="mt-12" title="See it on your own video." text="Upload a finished video and get unique copies with different captions." button="Start with DuupFlow" />
        </Section>

        {/* ── How to choose ── */}
        <Section narrow>
          <SectionHead title="How to choose a video spoofer" />
          <Bullets
            items={[
              "<strong>Count your accounts and platforms.</strong> One Instagram account and many accounts on several platforms need different tools.",
              "<strong>Check what changes.</strong> A new file (metadata, encoding) is the minimum. Visible changes, like the caption and subtitles, matter when many accounts post the same video.",
              "<strong>Check the real limit.</strong> Look at copies per video and copies per month, not only the headline price.",
              "<strong>Desktop or browser.</strong> A desktop app keeps files on your computer. A web app lets a whole team work from anywhere.",
              "<strong>Team features.</strong> If VAs post for you, look for seats, roles and one space per creator.",
            ]}
          />
          <p className="mt-8 text-base leading-relaxed text-ink-muted">
            Comparing two tools in detail? Read{" "}
            <Link href="/metaghost-alternative" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow vs MetaGhost</Link>,{" "}
            <Link href="/reeep-alternative" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow vs Reeep</Link>, or see{" "}
            <Link href="/pricing" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow pricing</Link>.
          </p>
        </Section>

        {/* ── Platform guides (internal linking) ── */}
        <Section narrow>
          <SectionHead
            title="Platform guides"
            lead="Why reposts lose reach on each platform, and how to spoof videos for it."
          />
          <div className="grid gap-4 sm:grid-cols-2">
            {[
              { href: "/instagram-spoofer", h: "Instagram spoofer", p: "Repost your Reels on every account without the duplicate flag." },
              { href: "/tiktok-spoofer", h: "TikTok spoofer", p: "Post the same video on every TikTok account, each copy unique." },
              { href: "/blog/instagram-unoriginal-content-rule", h: "Instagram's unoriginal content rule", p: "Why reposts get 0 views on Instagram, and what counts as original." },
              { href: "/blog/tiktok-ineligible-for-recommendation", h: "TikTok “ineligible for recommendation”", p: "What it means, the 5 most common causes and how to fix it." },
            ].map((l) => (
              <Link key={l.href} href={l.href} className="group block rounded-card border border-line bg-surface p-5 shadow-1 transition hover:border-line-strong hover:shadow-2">
                <span className="text-base font-semibold text-ink group-hover:text-primary">{l.h} →</span>
                <span className="mt-1 block text-sm leading-relaxed text-ink-muted">{l.p}</span>
              </Link>
            ))}
          </div>
        </Section>

        <Faq items={FAQ} />

        {/* ── Final CTA ── */}
        <section className="px-6 pt-6 pb-16 md:pb-24">
          <div className="mx-auto max-w-3xl">
            <CtaCallout title="Make your next repost unique." text="Plans start at €39/month." button="Create your account" />
            <SeeAlso
              links={[
                { href: "/instagram-spoofer", text: "Instagram spoofer" },
                { href: "/tiktok-spoofer", text: "TikTok spoofer" },
                { href: "/onlyfans-agency-tools", text: "Best tools for OnlyFans agencies" },
                { href: "/metaghost-alternative", text: "MetaGhost alternative" },
                { href: "/reeep-alternative", text: "Reeep alternative" },
                { href: "/pricing", text: "Pricing" },
              ]}
            />
            <p className="mt-10 text-center text-xs text-ink-muted">
              Competitor information verified on metaghost.io, reeep.it and duplyfi.com in {CHECKED}.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
