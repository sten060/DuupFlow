// English-only SEO tool page (no French version, no hreflang). /fr/instagram-spoofer is
// 301-redirected here by the middleware (EN_ONLY in src/lib/i18n/routes.ts).
// Server-rendered: the whole text is in the HTML without JavaScript.

import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ogImageFor } from "@/lib/i18n/seo";
import SpooferToolPage, { CONTENT, canonicalFor } from "@/components/marketing/SpooferToolPage";

const C = CONTENT.instagram;
const CANONICAL = canonicalFor("instagram");

export const metadata: Metadata = {
  title: C.title,
  description: C.description,
  alternates: { canonical: CANONICAL },
  openGraph: {
    title: C.title,
    description: C.description,
    url: `https://www.duupflow.com${CANONICAL}`,
    type: "website",
    images: [ogImageFor("en")],
    locale: "en_US",
  },
};

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale === "fr") permanentRedirect(CANONICAL);
  if (locale !== "en") notFound();
  return <SpooferToolPage platform="instagram" />;
}
