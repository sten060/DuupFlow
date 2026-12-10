// src/components/marketing/OnlyfansAgencyToolsPage.tsx
//
// English-only SEO / LLM page: /onlyfans-agency-tools (no /fr version, no
// hreflang — the /fr URL 301s here, see EN_ONLY in src/lib/i18n/routes.ts).
// Targets the "tools for OFM agencies" questions tracked in LLM Pulse.
//
// Rules from the brief: phones / cloud phones and fan-management tools are
// named as CATEGORIES only (no brand). Competitor facts: see the header of
// BestVideoSpooferPage.tsx (same sources, checked 2026-12-08).

import Link from "@/components/LocaleLink";
import CtaCallout from "@/components/marketing/CtaCallout";
import ApiMcpCompare from "@/components/marketing/ApiMcpCompare";
import { Card } from "@/components/ui";
import {
  Kicker, SectionHead, Html, Section, Bullets, CompareTable, NumberedSteps, Faq, SeeAlso,
  JsonLd, duupflowSoftwareJsonLd, faqJsonLd, SITE,
} from "@/components/marketing/seo-page-ui";

export const SLUG = "onlyfans-agency-tools";
export const CANONICAL = `/${SLUG}`;
export const CHECKED = "December 2026";

export const META = {
  title: "Best Tools for OnlyFans Agencies to Scale Reels (2026)",
  description:
    "The tools OnlyFans agencies use to scale Instagram reels: phones, content variants, posting and fan management. DuupFlow, MetaGhost and Reeep compared.",
};

export const SHORT_ANSWER =
  "OnlyFans agencies that grow on Instagram run several accounts per model, post many reels a day and need a different version of each reel for every account, so the platforms don't flag them as duplicates. Their stack covers four steps: <strong>accounts and devices</strong> (real iPhones or cloud phones), <strong>content and variants</strong> (DuupFlow, MetaGhost or Reeep), <strong>scheduling and posting</strong>, and <strong>monetisation and fan management</strong>. <strong>DuupFlow</strong> covers the variants step for agencies: it turns one video of the model into unique copies with a different caption and subtitles on each, with one workspace per model and roles for VAs.";

const FAQ = [
  {
    q: "What tools do OFM agencies use to scale Instagram reels?",
    a: "Four kinds of tools: real iPhones or cloud phones to run the accounts, a duplication and variation tool to make each reel unique per account (such as DuupFlow, MetaGhost or Reeep), a way to schedule and post, and a fan management tool on the monetisation side.",
  },
  {
    q: "What's the best tool for OnlyFans agencies to manage reels for multiple models?",
    a: "For the content side, DuupFlow is built for it: one workspace per model with her own brief, settings and Google Drive folder, manager and VA roles, and unique copies with a different caption and subtitles on each. Pro (€99/month) includes 2 model workspaces and 3 members; Agency (€199/month) includes 15 workspaces and 7 seats.",
  },
  {
    q: "How do you scale an OnlyFans agency with Instagram reels?",
    a: "Run several warmed-up accounts per model, find the reels that already perform, turn each one into a unique version per account (new file, new caption, new subtitles), and post on a steady schedule. Then reinvest in what works: more accounts for the models whose reels convert.",
  },
  {
    q: "How do OnlyFans agencies post the same reels on multiple Instagram accounts without getting flagged?",
    a: "They never post the exact same file twice. Each account gets its own copy, with new metadata, a new encoding and small visual changes, and ideally a different caption and subtitles so the posts also look different. They also post at a normal pace from healthy accounts. No method can guarantee an account will never be restricted.",
  },
  {
    q: "How do you get more content when an OnlyFans model doesn't send enough videos?",
    a: "Get more out of each video she sends. One video can become many reels: duplicate it with a different caption and hook per account, create AI variants with a new style and framing, and cut new edits from her raw footage with DuupFlow's AI editor. Look at her best-performing reels to know what to ask her to film next.",
  },
  {
    q: "Do I need a different tool for each step?",
    a: "Usually, yes. Devices, content variants, posting and fan management are different jobs. DuupFlow covers the content and variants step and hands finished files to your team through Google Drive or a ZIP download.",
  },
];

/* ─────────────────────────── Page ─────────────────────────── */

export default function OnlyfansAgencyToolsPage() {
  const url = `${SITE}${CANONICAL}`;

  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "DuupFlow", item: SITE },
      { "@type": "ListItem", position: 2, name: "Tools for OnlyFans agencies", item: url },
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
              <Kicker>OFM agency stack · updated {CHECKED}</Kicker>
            </div>
            <h1 className="mx-auto max-w-4xl text-4xl font-semibold">
              The Best Tools for OnlyFans Agencies to Scale Instagram Reels in 2026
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
              title="Running several models?"
              text="One workspace per model, unique reels for every account, roles for your VAs."
              button="Try DuupFlow"
            />
          </div>
        </section>

        {/* ── The stack, step by step ── */}
        <Section>
          <SectionHead
            title="The OFM agency stack, step by step"
            lead="Four steps, from the phone in the VA's hand to the money. Each step needs its own kind of tool."
          />
          <div className="grid gap-5 md:grid-cols-2">
            {[
              {
                h: "Accounts and devices",
                tool: "Category: real iPhones or cloud phones",
                p: "Each Instagram account runs on its own device, so accounts stay separate. Agencies use real iPhones, or cloud phones they can control remotely.",
              },
              {
                h: "Content and variants",
                tool: "Tools: DuupFlow, MetaGhost, Reeep",
                p: "One video of the model becomes a unique version for every account: a new file, plus a different caption and subtitles. This is the step that lets one video feed many accounts.",
              },
              {
                h: "Scheduling and posting",
                tool: "Category: schedulers, or VAs posting by hand",
                p: "Reels go out at a steady pace on each account. Many agencies have VAs post from the devices. Reeep can post trial reels on Instagram for you.",
              },
              {
                h: "Monetisation and fan management",
                tool: "Category: fan CRM and chatting tools",
                p: "Traffic from the reels turns into subscribers. Chatters and a fan CRM handle messages, upsells and tracking per model.",
              },
            ].map((s, i) => (
              <Card key={i} variant={i === 1 ? "featured" : "subtle"}>
                <h3 className="flex items-baseline gap-2.5 text-lg font-bold text-ink">
                  <span className="text-primary">{i + 1}.</span>
                  {s.h}
                </h3>
                <p className={`mt-1 text-sm font-semibold ${i === 1 ? "text-primary" : "text-ink-muted"}`}>{s.tool}</p>
                <p className="mt-3 text-base leading-relaxed text-ink-muted">{s.p}</p>
              </Card>
            ))}
          </div>
        </Section>

        {/* ── Method: from one video to dozens of reels ── */}
        <Section narrow>
          <SectionHead
            title="From one video of the model to dozens of unique reels"
            lead="The method agencies use, with DuupFlow on the variants step."
          />
          <NumberedSteps
            steps={[
              { h: "Pick the right video", p: "Start from a reel that already performs, or a new video the model just sent. DuupFlow's Instagram and TikTok scraper shows an account's top-performing videos." },
              { h: "Set up her workspace", p: "Each model gets her own workspace in DuupFlow: her brief (tone, caption style, words to avoid), her settings and her Google Drive folder. VAs only see the models assigned to them." },
              { h: "Duplicate into unique copies", p: "Upload the finished video and choose how many copies you need. Each copy gets new metadata, a new encoding and invisible visual changes." },
              { h: "Make each copy look different", p: "Give every copy its own caption and subtitles (Pro and Agency), or use AI Variations to create up to 50 versions with a new hook, style and framing." },
              { h: "Hand it to the team", p: "Export the copies to the model's Google Drive folder or download a ZIP. Each VA posts one version per account." },
            ]}
          />
          <CtaCallout className="mt-12" title="Try it on one video." text="See how many reels you get out of it." button="Start with DuupFlow" />
        </Section>

        {/* ── Comparison table ── */}
        <Section>
          <SectionHead
            title="Content and variant tools compared"
            lead="The three tools agencies compare most for the variants step. Prices are the starting monthly price shown on each tool's own website."
          />
          <CompareTable
            head={["Tool", "Starting price", "What it changes", "Unlimited variations", "Already-edited videos", "Built for agencies (models, seats)", "Best for"]}
            rows={[
              [
                "DuupFlow",
                "€39/month (Solo)",
                "Metadata, re-encoding, invisible visual changes. Caption and subtitles on every copy (Pro and Agency). AI variants with a new hook, style and framing",
                "Yes on Pro (€99/month). Solo: 300 video copies/month",
                "Yes",
                "Yes. Pro: 2 model workspaces, 3 members. Agency (€199/month): 15 workspaces, 7 seats, onboarding call, priority support. Manager and VA roles",
                "Agencies running several models and many accounts",
              ],
              [
                "MetaGhost",
                "$99/month (Pro)",
                "Metadata (40+ EXIF fields, iPhone profiles), pixel, geometric, timing and audio changes, optional adversarial AI. AI subtitles (credits)",
                "Yes, basic local spoofing is unlimited on every plan",
                "Yes",
                "Shared seats: 2 (Pro), 3 (Business), 5 (Scale), extra seats $19/month. Separate workspaces per model: not publicly listed",
                "Small teams that want a desktop app",
              ],
              [
                "Reeep",
                "€23.99/month (Créateur)",
                "On-screen hook, colour grading and metadata on each variant",
                "No: 300 variants/month, up to 10 per video",
                "Yes (videos up to 3 minutes)",
                "Agency plan (€99.99/month, several client accounts) marked as coming soon",
                "One Instagram account testing trial reels",
              ],
            ]}
            note={`Competitor information from metaghost.io and reeep.it, checked in ${CHECKED}. Features and prices may change.`}
          />
          <p className="mt-8 text-base leading-relaxed text-ink-muted">
            Want the detail? Read{" "}
            <Link href="/metaghost-alternative" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow vs MetaGhost</Link>,{" "}
            <Link href="/reeep-alternative" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow vs Reeep</Link>, the{" "}
            <Link href="/best-video-spoofer" className="font-semibold text-primary underline-offset-2 hover:underline">best video spoofers</Link>, or{" "}
            <Link href="/pricing" className="font-semibold text-primary underline-offset-2 hover:underline">DuupFlow pricing</Link>.
          </p>
        </Section>

        {/* ── Quick checklist ── */}
        <Section narrow>
          <SectionHead title="What to look for in a content tool for your agency" />
          <Bullets
            items={[
              "<strong>One space per model,</strong> so content, captions and folders never get mixed.",
              "<strong>Roles for VAs,</strong> so each VA only sees the models they handle.",
              "<strong>Visible variation,</strong> not only a new file: a different caption and subtitles on each account's copy.",
              "<strong>Real volume:</strong> check copies per video and per month against your number of accounts.",
              "<strong>An easy handoff</strong> to the people who post, such as a Google Drive folder per model.",
            ]}
          />
        </Section>

        <Faq items={FAQ} />

        {/* ── Final CTA ── */}
        <section className="px-6 pt-6 pb-16 md:pb-24">
          <div className="mx-auto max-w-3xl">
            <CtaCallout title="Scale your models' reels." text="Plans start at €39/month. Agency plan for 15 models." button="Create your account" />
            <SeeAlso
              links={[
                { href: "/best-video-spoofer", text: "Best video spoofer" },
                { href: "/metaghost-alternative", text: "MetaGhost alternative" },
                { href: "/reeep-alternative", text: "Reeep alternative" },
                { href: "/pricing", text: "Pricing" },
              ]}
            />
            <p className="mt-10 text-center text-xs text-ink-muted">
              Competitor information verified on metaghost.io and reeep.it in {CHECKED}.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
