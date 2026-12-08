// English-only SEO page (no French version, no hreflang). /fr/onlyfans-agency-tools is
// 301-redirected here by the middleware (EN_ONLY in src/lib/i18n/routes.ts).
// Server-rendered: the whole text is in the HTML without JavaScript.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ogImageFor } from "@/lib/i18n/seo";
import OnlyfansAgencyToolsPage, { CANONICAL, META } from "@/components/marketing/OnlyfansAgencyToolsPage";

export const metadata: Metadata = {
  title: META.title,
  description: META.description,
  alternates: { canonical: CANONICAL },
  openGraph: {
    title: META.title,
    description: META.description,
    url: `https://www.duupflow.com${CANONICAL}`,
    type: "article",
    images: [ogImageFor("en")],
    locale: "en_US",
  },
};

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale === "fr") permanentRedirect(CANONICAL);
  if (locale !== "en") notFound();
  return <OnlyfansAgencyToolsPage />;
}
