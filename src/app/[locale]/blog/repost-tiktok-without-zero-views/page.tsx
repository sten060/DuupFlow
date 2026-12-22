// Guide EN uniquement : /blog/repost-tiktok-without-zero-views (pas de version
// FR, pas de hreflang ; /fr/... → 301 vers l'anglais, EN_ONLY dans
// src/lib/i18n/routes.ts).
//
// Sources des faits :
//  • TikTok : page officielle « For You feed Eligibility Standards » (lue le
//    22/12/2026) — les analytics indiquent si une vidéo a été rendue
//    inéligible ; peu de vues ne veut pas forcément dire qu'une règle a été
//    enfreinte. Aucune durée ni délai « sûr » publié : on n'en invente pas.
//  • Faits DuupFlow : voir l'en-tête de src/components/marketing/SpooferToolPage.tsx.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import GuideArticle, { a, guideMetadata, type GuideCanonical, type GuideCopy } from "../_components/GuideArticle";

const PUBLISHED_AT = "2026-12-22";
const CANONICAL: GuideCanonical = { en: "/blog/repost-tiktok-without-zero-views" };
const CTA_HREF = "/register?utm_source=blog&utm_medium=organic&utm_campaign=repost_tiktok";

const COPY: GuideCopy = {
  title: "How to Repost a TikTok Without Getting 0 Views (2026 Guide)",
  description:
    "Why reposted TikToks get 0 views, the mistakes to avoid, and a clean method to repost a video or post it on several TikTok accounts without losing reach.",
  h1: "How to repost a TikTok without getting 0 views",
  crumb: "Repost a TikTok without 0 views",
  tag: "Guide",
  reading: 7,
  sections: [
    { id: "why", label: "Why a repost drops to 0 views" },
    { id: "mistakes", label: "Mistakes to avoid" },
    { id: "method", label: "The method, step by step" },
    { id: "duupflow", label: "How DuupFlow automates it" },
    { id: "faq", label: "FAQ" },
  ],
  body: [
    {
      t: "answer",
      q: "Why does my reposted TikTok get 0 views?",
      html: "Because TikTok recognizes it as content that was already published, and it doesn't push unoriginal content to the For You feed. The video stays on your profile but only reaches a few people. To repost successfully, upload a new file that also <strong>looks</strong> different: new caption, subtitles or framing, on each account.",
    },
    { t: "lead", html: "Your video did 200k views. You repost it a month later, or post it on a second account, and it gets 0, 12, maybe 40 views. It's the same video, so why does it flop?" },
    { t: "p", html: "Because for TikTok, it isn't a new video. This guide explains why reposts die, the mistakes that make it worse, and a simple method to repost your best videos, on one account or on several, without starting from zero." },

    { t: "h2", id: "why", html: "Why a repost drops to 0 views" },
    { t: "p", html: "Almost all TikTok views come from the For You feed. Followers are a small part of reach. So when TikTok decides not to recommend a video, views collapse, even if nothing looks wrong on your side." },
    { t: "visual", kind: "reach", platform: "tiktok" },
    { t: "p", html: "TikTok doesn't recommend content it sees as unoriginal. A repost of a video that already ran, or the same clip posted on several accounts, is exactly that. TikTok can recognize it in several ways:" },
    { t: "ul", items: [
      "<strong>The exact file.</strong> Uploading the same file twice is the easiest match there is.",
      "<strong>The metadata.</strong> Same device, same date, same encoder: the hidden information in the file gives it away.",
      "<strong>What's on screen.</strong> TikTok also looks at the images, the text, the subtitles and the sound. Two different files that show exactly the same thing can still be linked.",
    ] },
    { t: "p", html: `Sometimes TikTok tells you directly with an \"ineligible for recommendation\" notice on the video. We explain that label and its other causes in ${a("/blog/tiktok-ineligible-for-recommendation", "TikTok \"ineligible for recommendation\": what it means and how to fix it")}. TikTok also notes that low views alone don't always mean a rule was broken: check your analytics before drawing conclusions.` },

    { t: "h2", id: "mistakes", html: "Mistakes to avoid" },
    { t: "ol", items: [
      "<strong>Re-uploading the exact same file.</strong> It's the first thing that gets matched.",
      "<strong>Downloading your own TikTok and posting it again.</strong> You get a lower-quality file, often with TikTok's watermark, which is a trigger on its own.",
      "<strong>Thinking a new name or a one-second trim is enough.</strong> The name isn't part of the video, and a tiny trim leaves the picture almost identical.",
      "<strong>Posting the same video on all your accounts at the same minute.</strong> Several identical uploads at once are an easy pattern to spot.",
      "<strong>Leaving other apps' watermarks or QR codes.</strong> TikTok treats them as content made for, or taken from, somewhere else.",
      "<strong>Reposting again and again after a flag.</strong> Several flagged videos in a row can slow down the whole account for a while.",
    ] },

    { t: "h2", id: "method", html: "The method to repost cleanly" },
    { t: "p", html: "The idea: TikTok should see a new video every time, both in the file and on screen. Here's how." },
    { t: "h3", html: "1. Start from your best file" },
    { t: "p", html: "Use the original export of your video, at full resolution, without TikTok's watermark. Never start from a video downloaded back from TikTok." },
    { t: "h3", html: "2. Make it a new file" },
    { t: "p", html: "Each upload should have new metadata (device, date), a new encoding and small changes the eye doesn't notice. This removes the exact match. Keep the same quality: a blurry copy can be flagged as low quality instead." },
    { t: "visual", kind: "diff", platform: "tiktok" },
    { t: "h3", html: "3. Change what people see" },
    { t: "p", html: "This is the step most people skip, and the one that matters most today. For each version, change at least one visible element:" },
    { t: "ul", items: [
      "the hook or caption on screen;",
      "the subtitles, or their style;",
      "the framing, the speed or the colours, slightly;",
      "the description and the cover when you post.",
    ] },
    { t: "visual", kind: "variants", platform: "tiktok" },
    { t: "h3", html: "4. One version per account" },
    { t: "p", html: "If you run several TikTok accounts, never give two accounts the same version. Each account gets its own file and its own visible variant." },
    { t: "h3", html: "5. Space your posts" },
    { t: "p", html: "Spread the uploads over the day or the week, and keep a normal rhythm on each account. TikTok doesn't publish a \"safe\" delay, so don't trust anyone who gives you a magic number." },
    { t: "p", html: "No method can guarantee a video will never be flagged: platforms keep changing. But a new file with visible differences is the most reliable way to repost today." },
    { t: "callout", n: 0 },

    { t: "h2", id: "duupflow", html: "How DuupFlow automates it" },
    { t: "p", html: "Steps 2, 3 and 4 are the ones that take time when you do them by hand. DuupFlow does them for you, in bulk:" },
    { t: "ul", items: [
      "<strong>A new file for every copy:</strong> realistic iPhone metadata with a different model per copy, a new date, an optional location with GPS, a new encoding and an invisible pixel layer.",
      "<strong>Same quality as your original:</strong> resolution and bitrate kept, up to 4K, and a copy is never heavier than the original.",
      "<strong>Visible variants:</strong> captions and subtitles that change on every copy (Pro and Agency), and AI Variations that create up to 50 versions of one video with a rewritten caption, a new style, framing, speed and colours.",
      "<strong>Ready to post:</strong> download your copies as a ZIP or send them to Google Drive, then post one per account.",
    ] },
    { t: "mockup", platform: "tiktok" },
    { t: "p", html: `Everything that changes in each copy is detailed on the ${a("/tiktok-spoofer", "TikTok spoofer")} page. Reposting Reels too? See the ${a("/instagram-spoofer", "Instagram spoofer")}, or go back to the ${a("/", "DuupFlow home page")}.` },
  ],
  faq: [
    {
      q: "Why does my reposted TikTok get 0 views?",
      a: "Because TikTok recognizes it as already published and doesn't push unoriginal content to the For You feed, where most views come from. The video stays on your profile but reaches very few people.",
    },
    {
      q: "Can I post the same video on multiple TikTok accounts?",
      a: "Yes, but not the same file. Give each account its own version: a new file plus a visible difference (caption, subtitles, framing), and space the posts out.",
    },
    {
      q: "Should I delete the old video before reposting?",
      a: "It isn't required. If the old video was flagged, you can delete or archive it, then post a new, different version. Don't post the exact same version again.",
    },
    {
      q: "Does editing the caption or description alone work?",
      a: "The description you type isn't part of the video, so it doesn't make the file different. Changing the caption on screen helps more, especially combined with a new file.",
    },
    {
      q: "How long should I wait before reposting a TikTok?",
      a: "TikTok doesn't publish a delay. What matters most is that the repost is a new file that looks different. Keep a normal posting rhythm and avoid posting the same video on every account at once.",
    },
  ],
  cta: [
    { title: "Running several TikTok accounts?", text: "DuupFlow turns one video into unique copies, each with its own caption and subtitles.", button: "Try DuupFlow" },
    { title: "Give your best videos a second life.", text: "Plans start at €39/month.", button: "Create your account" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  return guideMetadata("en", COPY, CANONICAL, PUBLISHED_AT);
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale === "fr") permanentRedirect(CANONICAL.en);
  if (locale !== "en") notFound();
  return <GuideArticle lang="en" copy={COPY} canonical={CANONICAL} publishedAt={PUBLISHED_AT} ctaHref={CTA_HREF} />;
}
