// Titre unique + canonical / hreflang de la page /partners (la page elle-même est client).
import type { Metadata } from "next";
import { asLocale, pageMetadata } from "@/lib/i18n/seo";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata(asLocale(locale), "/partners", {
    en: {
      title: "Partners — DuupFlow",
      description: "The tools DuupFlow works with: monetization, CRM and more for creator agencies. Plus the DuupFlow affiliate program.",
    },
    fr: {
      title: "Partenaires — DuupFlow",
      description: "Les outils partenaires de DuupFlow : monétisation, CRM et plus pour les agences de créateurs. Et le programme d’affiliation DuupFlow.",
    },
  });
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
