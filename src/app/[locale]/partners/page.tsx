"use client";

// Page « Partenaires » (FR + EN), 100 % design system.
//   1. Grille des partenaires officiels — données : src/data/partners.ts
//      (logo, nom, une ligne, lien vers l'article, lien vers le site).
//   2. Programme d'affiliation : accès espace partenaire + formulaire, qui
//      poste vers /api/support/contact (Supabase + hello@duupflow.com), inchangé.

import Link from "@/components/LocaleLink";
import { useState } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { NavPill, Footer, SmoothScroll, Brand } from "@/components/landing/shell";
import { Badge, Button, Card, Input, Textarea, cardClasses } from "@/components/ui";
import { PartnerCard } from "@/components/landing/PartnersSection";
import { PARTNERS } from "@/data/partners";

export default function PartenairePage() {
  const { t, locale } = useTranslation();
  const en = locale === "en";
  const [form, setForm] = useState({ nom: "", prenom: "", email: "", agence: "", message: "" });
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm({ ...form, [e.target.name]: e.target.value });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      // Reuse the support channel: saved in Supabase + emailed to hello@duupflow.com.
      const res = await fetch("/api/support/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: `${form.prenom.trim()} ${form.nom.trim()} — ${form.email.trim()}`,
          subject: `Demande partenaire / affiliation${form.agence.trim() ? ` — ${form.agence.trim()}` : ""}`,
          message: `Agence : ${form.agence.trim() || "—"}\n\n${form.message.trim() || "(aucun message)"}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        setSubmitted(true);
      } else {
        setError(data.error || t("partenaire.errorGeneric"));
      }
    } catch {
      setError(t("partenaire.errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="lunera min-h-screen bg-canvas text-ink">
      <SmoothScroll />
      <NavPill />

      <section className="px-6 pb-24 pt-36 sm:pt-44">
        <div className="mx-auto max-w-5xl">
          <Link href="/" className="mb-8 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink">
            {t("partenaire.backToHome")}
          </Link>

          {/* 1. Partenaires officiels */}
          <div className="text-center">
            <Badge variant="primary">{en ? "Partners" : "Partenaires"}</Badge>
            <h1 className="mx-auto mt-6 max-w-3xl text-4xl font-semibold leading-tight tracking-tight text-ink">
              {en ? "The tools that work with DuupFlow" : "Les outils qui travaillent avec DuupFlow"}
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-ink-muted">
              {en
                ? "DuupFlow produces the content. Our partners cover what comes next: monetization, fan management, agency operations."
                : "DuupFlow produit le contenu. Nos partenaires couvrent la suite : monétisation, gestion des fans, opérations d'agence."}
            </p>
          </div>

          <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {PARTNERS.map((p) => (
              <PartnerCard key={p.key} partner={p} locale={en ? "en" : "fr"} />
            ))}
          </div>

          {/* 2. Programme d'affiliation */}
          <div className="mt-24 text-center">
            <h2 className="text-3xl font-semibold tracking-tight text-ink">
              {t("partenaire.title")} <Brand />
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-ink-muted">
              {t("partenaire.subtitle")}
            </p>
          </div>

          <div className="mt-10 grid items-stretch gap-6 md:grid-cols-2">
            {/* Déjà partenaire */}
            <Link
              href="/affiliate-login"
              className={`group flex flex-col items-center justify-center text-center ${cardClasses({ padding: "lg", interactive: true })}`}
            >
              <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-card bg-primary/10 text-primary">
                <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-3a2.25 2.25 0 00-2.25 2.25V9m-3 0h13.5A1.5 1.5 0 0120.25 10.5v9A1.5 1.5 0 0118.75 21H5.25a1.5 1.5 0 01-1.5-1.5v-9A1.5 1.5 0 015.25 9z" />
                </svg>
              </span>
              <h3 className="text-xl font-semibold text-ink">{t("partenaire.alreadyPartner")}</h3>
              <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-muted">{t("partenaire.alreadyPartnerDesc")}</p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                {en ? "Access my dashboard" : "Accéder à mon espace"}
                <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
              </span>
            </Link>

            {/* Devenir partenaire */}
            <Card padding="lg">
              <div className="mb-6 flex flex-col items-center text-center">
                <span className="mb-5 flex h-14 w-14 items-center justify-center rounded-card bg-primary/10 text-primary">
                  <svg width="26" height="26" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </span>
                <h3 className="text-xl font-semibold text-ink">{t("partenaire.becomePartner")}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t("partenaire.becomePartnerDesc")}</p>
              </div>

              {submitted ? (
                <div className="rounded-card border border-success/25 bg-success/10 p-6 text-center">
                  <p className="font-medium text-success">{t("partenaire.successMessage")}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <Input name="nom" aria-label={t("partenaire.nomPlaceholder")} placeholder={t("partenaire.nomPlaceholder")} required value={form.nom} onChange={handleChange} />
                    <Input name="prenom" aria-label={t("partenaire.prenomPlaceholder")} placeholder={t("partenaire.prenomPlaceholder")} required value={form.prenom} onChange={handleChange} />
                  </div>
                  <Input name="email" type="email" aria-label={t("partenaire.emailPlaceholder")} placeholder={t("partenaire.emailPlaceholder")} required value={form.email} onChange={handleChange} />
                  <Input name="agence" aria-label={t("partenaire.agencePlaceholder")} placeholder={t("partenaire.agencePlaceholder")} required value={form.agence} onChange={handleChange} />
                  <Textarea name="message" aria-label={t("partenaire.messagePlaceholder")} placeholder={t("partenaire.messagePlaceholder")} rows={4} value={form.message} onChange={handleChange} className="resize-none" />
                  {error && (
                    <p className="rounded-control border border-danger/25 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>
                  )}
                  <Button type="submit" variant="primary" fullWidth loading={loading}>
                    {loading ? t("partenaire.submitting") : t("partenaire.submitButton")}
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
