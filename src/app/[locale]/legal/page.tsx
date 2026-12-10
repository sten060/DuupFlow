"use client";

import Link from "@/components/LocaleLink";
import { useTranslation } from "@/lib/i18n/context";
import { NavPill, Footer } from "@/components/landing/shell";
import { Card, cardClasses } from "@/components/ui";

export default function LegalPage() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <NavPill />

      <main className="max-w-4xl mx-auto px-6 pb-16 pt-32 sm:pt-40">
        <h1 className="text-4xl font-bold text-ink mb-3">{t("legal.title")}</h1>
        <p className="text-ink-muted text-base mb-12">
          {t("legal.subtitle")}
        </p>

        {/* Legal docs links */}
        <div className="grid sm:grid-cols-2 gap-4 mb-12">
          <Link href="/legal/terms"
            className={cardClasses({ interactive: true, className: "group" })}>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-control bg-primary/10">
              <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-ink mb-1 group-hover:text-primary transition">
              {t("legal.cguTitle")}
            </h2>
            <p className="text-sm text-ink-muted">{t("legal.cguDesc")}</p>
          </Link>

          <Link href="/legal/privacy"
            className={cardClasses({ interactive: true, className: "group" })}>
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-control bg-primary/10">
              <svg className="h-5 w-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            </div>
            <h2 className="text-base font-semibold text-ink mb-1 group-hover:text-primary transition">
              {t("legal.privacyTitle")}
            </h2>
            <p className="text-sm text-ink-muted">{t("legal.privacyDesc")}</p>
          </Link>
        </div>

        {/* Publisher info */}
        <Card className="space-y-4 text-sm text-ink-muted">
          <h2 className="text-base font-semibold text-ink">{t("legal.publisherTitle")}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <p className="text-ink-muted text-xs mb-1 uppercase tracking-wider">{t("legal.publisherTitle")}</p>
              <p>{t("legal.publisher")}</p>
            </div>
            <div>
              <p className="text-ink-muted text-xs mb-1 uppercase tracking-wider">{t("legal.website")}</p>
              <p>{t("legal.website")}</p>
            </div>
            <div>
              <p className="text-ink-muted text-xs mb-1 uppercase tracking-wider">{t("legal.contactLabel")}</p>
              <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>
            </div>
            <div>
              <p className="text-ink-muted text-xs mb-1 uppercase tracking-wider">Hosting</p>
              <p>{t("legal.hosting")}</p>
            </div>
          </div>
        </Card>

        <div className="mt-8 text-sm text-ink-muted">
          <Link href="/" className="hover:text-ink transition">{t("legal.backToHome")}</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
