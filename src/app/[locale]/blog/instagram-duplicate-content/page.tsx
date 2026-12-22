// Guide EN uniquement : /blog/instagram-duplicate-content (pas de version FR,
// pas de hreflang ; /fr/blog/instagram-duplicate-content → 301 vers l'anglais,
// EN_ONLY dans src/lib/i18n/routes.ts).
//
// Sources des faits :
//  • Instagram favorise le contenu original et peut remplacer un repost par
//    l'original dans les recommandations : annonce Instagram d'avril 2024
//    (mise à jour du classement « originalité »).
//  • PDQ et TMK+PDQF : technologies de correspondance photo / vidéo publiées
//    en open source par Meta (2019), conçues pour retrouver des contenus
//    quasi identiques. On ne dit PAS qu'Instagram les utilise pour les reposts :
//    Instagram ne publie pas sa méthode.
//  • Faits DuupFlow : voir l'en-tête de src/components/marketing/SpooferToolPage.tsx.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import GuideArticle, { a, guideMetadata, type GuideCanonical, type GuideCopy } from "../_components/GuideArticle";

const PUBLISHED_AT = "2026-12-22";
const CANONICAL: GuideCanonical = { en: "/blog/instagram-duplicate-content" };
const CTA_HREF = "/register?utm_source=blog&utm_medium=organic&utm_campaign=instagram_duplicate_content";

const COPY: GuideCopy = {
  title: "Instagram Duplicate Content: How Detection Works & How to Repost",
  description:
    "Does Instagram detect reposts? How it spots duplicate videos (file, metadata, visual match), what happens to them, and how to repost on several accounts.",
  h1: "Instagram duplicate content: how detection works and how to repost",
  crumb: "Instagram duplicate content",
  tag: "Guide",
  reading: 7,
  sections: [
    { id: "detection", label: "How Instagram spots a duplicate" },
    { id: "what-happens", label: "What happens to a duplicate" },
    { id: "best-practices", label: "How to repost the right way" },
    { id: "at-scale", label: "Doing it in volume with DuupFlow" },
    { id: "faq", label: "FAQ" },
  ],
  body: [
    {
      t: "answer",
      q: "Does Instagram detect duplicate content?",
      html: "Yes. Instagram can recognize a video that was already posted, on your account or elsewhere, and show it to fewer people. It can match the file itself, its metadata and what's on screen. To repost without losing reach, each version needs to be a new file that also <strong>looks</strong> different.",
    },
    { t: "lead", html: "You post a Reel that does well. You post the same Reel on a second account, or again on the first one a few weeks later. The second time, it barely moves. That's not bad luck: it's how Instagram treats content it has already seen." },
    { t: "p", html: "This guide explains, in plain words, how Instagram spots a duplicate, what happens to it, and how to repost your best videos on several accounts without them being treated as copies." },

    { t: "h2", id: "detection", html: "How Instagram spots a duplicate" },
    { t: "p", html: "Instagram doesn't publish exactly how it does this. But three kinds of signals are well known, and together they explain why a simple repost rarely works." },
    { t: "h3", html: "1. The file's fingerprint" },
    { t: "p", html: "Every file can be summed up as a short code computed from its content, like a fingerprint. Two identical files always give the same code. If you upload exactly the same video twice, the match is immediate: nothing even needs to be watched." },
    { t: "p", html: "This is also why renaming a file changes nothing. The name isn't part of the content, so the fingerprint stays the same." },
    { t: "h3", html: "2. The metadata" },
    { t: "p", html: "A video file carries hidden information: the phone or app that created it, the date, sometimes a location, the encoder used, technical settings. When two uploads share exactly the same metadata, it's another strong sign that they're the same video." },
    { t: "p", html: "Metadata is also where many tools leave traces. A file exported from an editing app or a downloader often says so in its metadata, which doesn't look like a video filmed on a phone." },
    { t: "h3", html: "3. Visual and audio similarity" },
    { t: "p", html: "This is the part people underestimate. Platforms can compare what's on screen, not only the file. Meta, Instagram's parent company, has even published open-source technology (called PDQ and TMK+PDQF) that finds near-identical photos and videos after small edits like a crop or a colour change. It was built to find harmful content, and Instagram doesn't say which tools it uses for reposts, but it shows that \"same picture, different file\" is a solved problem." },
    { t: "p", html: "In practice: a new file avoids the exact match, but if two posts <strong>look</strong> exactly the same, they can still be linked." },
    { t: "p", html: "Here is what a properly made copy changes compared with the original file, and what it keeps:" },
    { t: "visual", kind: "diff", platform: "instagram" },

    { t: "h2", id: "what-happens", html: "What happens to a video detected as a duplicate" },
    { t: "p", html: "Usually, nothing visible. The video isn't deleted, there's no warning, and your account isn't banned. What changes is distribution:" },
    { t: "visual", kind: "reach", platform: "instagram" },
    { t: "ul", items: [
      "<strong>Less reach in recommendations.</strong> Instagram said in 2024 that it favours original content and can show the original instead of a repost in recommendations. Your copy gets fewer chances in Reels and Explore.",
      "<strong>Views stall early.</strong> A repost that would have reached new people stays close to your followers, or even below.",
      "<strong>The account can suffer.</strong> An account that mostly reposts content without changes can see its overall reach drop, not only on one post.",
    ] },
    { t: "p", html: `For the full picture of the rule behind this, read ${a("/blog/instagram-unoriginal-content-rule", "Instagram's unoriginal content rule")}.` },

    { t: "h2", id: "best-practices", html: "How to repost the right way" },
    { t: "p", html: "Reposting isn't forbidden. Posting the same video on several of your own accounts isn't either. The goal is simply to stop giving Instagram an identical copy. Three habits make the difference." },
    { t: "h3", html: "Change the file" },
    { t: "p", html: "Each upload should be a new file: new metadata, new encoding, small changes the eye doesn't notice. This removes the exact match on the fingerprint and the metadata. Keep the quality: a blurry or heavily compressed copy hurts you for another reason." },
    { t: "h3", html: "Vary what people see" },
    { t: "p", html: "Because Instagram can compare what's on screen, the file alone isn't always enough. Give each version something visibly different:" },
    { t: "ul", items: [
      "a different caption or hook on screen;",
      "different subtitles, or a different subtitle style;",
      "a slightly different framing, speed or colour;",
      "a different description and cover when you post.",
    ] },
    { t: "visual", kind: "variants", platform: "instagram" },
    { t: "h3", html: "Space your posts" },
    { t: "p", html: "Don't publish the same video on all your accounts at the same minute. Spread the posts over the day or the week, and keep a normal posting rhythm on each account. Instagram doesn't publish a \"safe\" delay, so think like a real creator: each account has its own schedule." },
    { t: "p", html: "And a few basics: remove other apps' watermarks, only repost content you have the rights to, and follow Instagram's rules. No method can guarantee a repost will never be limited." },
    { t: "callout", n: 0 },

    { t: "h2", id: "at-scale", html: "Doing it in volume with DuupFlow" },
    { t: "p", html: "Doing all this by hand for one video is fine. For ten accounts and a video a day, it isn't. That's what DuupFlow automates:" },
    { t: "ul", items: [
      "<strong>New file every time:</strong> each copy gets realistic iPhone metadata (a different model per copy), a new date, an optional location with GPS, a new encoding and an invisible pixel layer.",
      "<strong>Same quality:</strong> the original resolution and bitrate are kept, up to 4K, and a copy is never heavier than the original.",
      "<strong>Visible differences:</strong> captions and subtitles that change on every copy (Pro and Agency), and AI Variations that create up to 50 versions with a rewritten caption, a new style, framing and colours.",
      "<strong>Made for teams:</strong> one space per creator, roles for your VAs, Google Drive import and export.",
    ] },
    { t: "mockup", platform: "instagram" },
    { t: "p", html: `See exactly what changes in each copy on the ${a("/instagram-spoofer", "Instagram spoofer")} page. Posting on TikTok too? The ${a("/tiktok-spoofer", "TikTok spoofer")} works the same way. Or start from the ${a("/", "DuupFlow home page")}.` },
  ],
  faq: [
    {
      q: "Does Instagram detect reposts?",
      a: "Yes. Instagram can recognize a video that was already posted and show it to fewer people. It can match the exact file, its metadata and what's on screen, so a simple re-upload is the easiest case to spot.",
    },
    {
      q: "Can I post the same video on multiple Instagram accounts?",
      a: "It isn't forbidden, but identical posts tend to lose reach. Give each account its own version: a new file, plus something visibly different like the caption or subtitles, and space the posts out.",
    },
    {
      q: "Is changing the metadata enough?",
      a: "Not on its own. New metadata and a new encoding avoid the exact-file match, but Instagram can also compare what's on screen. The most reliable approach combines a new file with visible changes.",
    },
    {
      q: "Does renaming the file or trimming one second work?",
      a: "Renaming does nothing: the name isn't part of the content. Trimming a second changes the file, but the picture is still almost identical, so it's a weak change on its own.",
    },
    {
      q: "How long should I wait before reposting the same video?",
      a: "Instagram doesn't publish a delay. What matters more is that the repost is a new file that looks different. Keep a normal rhythm on each account and avoid posting the same video everywhere at the same time.",
    },
  ],
  cta: [
    { title: "Reposting on several accounts?", text: "DuupFlow turns one video into unique copies, each with its own caption and subtitles.", button: "Try DuupFlow" },
    { title: "Make every repost a new post.", text: "Plans start at €39/month.", button: "Create your account" },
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
