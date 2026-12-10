"use client";

// Page contact / demande de démo — design clair "Lunera", branding DuupFlow.
// Le formulaire poste vers /api/support/contact (Supabase + hello@duupflow.com).

import { useEffect, useState } from "react";
import Link from "@/components/LocaleLink";
import { useTranslation } from "@/lib/i18n/context";
import { NavPill, Footer, SmoothScroll, Label } from "@/components/landing/shell";
import { Button, Card, Input, Textarea, cardClasses } from "@/components/ui";
import { isPaidPlan } from "@/lib/plans";

const requestTypes = (en: boolean) =>
  en ? ["Demo", "Partnership", "Affiliate", "Support", "Other"] : ["Démo", "Partenariat", "Affiliation", "Support", "Autre"];

const faqs = (en: boolean): [string, string][] =>
  en
    ? [
        ["How does DuupFlow avoid duplicates?", "Each copy gets unique metadata (device, date, encoder), a visual signature below the perception threshold and its own binary fingerprint. Your edit, audio and framing stay identical."],
        ["Does the quality drop?", "No. Original resolution and bitrate are preserved: 1080p stays 1080p, 4K stays 4K. No loss visible to the eye."],
        ["Which platforms does it work on?", "All of them. DuupFlow prepares the files, you post wherever you want: TikTok, Instagram, YouTube, X, Reddit, Threads…"],
        ["Can I use it for an agency / multiple accounts?", "Yes, that's actually the main use case. One video becomes dozens of unique variants to spread across all your accounts."],
        ["How long until I'm up and running?", "A few minutes: import your video, pick the number of variants, export. Allow ~3 min for 20 variants."],
      ]
    : [
        ["Comment DuupFlow évite-t-il les doublons ?", "Chaque copie reçoit des métadonnées uniques (appareil, date, encodeur), une signature visuelle sous le seuil de perception et une empreinte binaire propre. Ton montage, ton audio et ton cadrage restent identiques."],
        ["Est-ce que la qualité baisse ?", "Non. Résolution et bitrate d'origine conservés : une 1080p reste 1080p, une 4K reste 4K. Aucune perte visible à l'œil."],
        ["Ça marche sur quelles plateformes ?", "Toutes. DuupFlow prépare les fichiers, tu postes où tu veux : TikTok, Instagram, YouTube, X, Reddit, Threads…"],
        ["Puis-je l'utiliser pour une agence / plusieurs comptes ?", "Oui, c'est même l'usage principal. Une vidéo devient des dizaines de variantes uniques à répartir sur tous tes comptes."],
        ["Combien de temps pour être opérationnel ?", "Quelques minutes : tu importes ta vidéo, tu choisis le nombre de variantes, tu exportes. Compte ~3 min pour 20 variantes."],
      ];

export default function DemoRequestPage() {
  const { t, locale } = useTranslation();
  const en = locale === "en";
  const REQUEST_TYPES = requestTypes(en);
  const FAQS = faqs(en);
  const [plan, setPlan] = useState<string | null>(null);
  const [nom, setNom] = useState("");
  const [prenom, setPrenom] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sujet, setSujet] = useState(REQUEST_TYPES[0]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    try {
      const p = new URLSearchParams(window.location.search).get("plan");
      if (isPaidPlan(p)) setPlan(p);
    } catch {}
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim() || !prenom.trim() || !email.trim() || !message.trim()) {
      setError(t("demoRequest.errorRequired"));
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/support/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contact: `${prenom.trim()} ${nom.trim()} — ${email.trim()}`,
          subject: `${sujet}${plan ? ` (${plan})` : ""}`,
          message: message.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) setSent(true);
      else setError(data.error || t("demoRequest.errorGeneric"));
    } catch {
      setError(t("demoRequest.errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  const INFOS = [
    {
      title: en ? "Write to us" : "Écris-nous",
      desc: en ? "A reply within 24 business hours, usually much sooner." : "Une réponse sous 24h ouvrées, en général bien avant.",
      value: "hello@duupflow.com",
      href: "mailto:hello@duupflow.com",
      external: false,
      icon: <path d="M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm0 1 8 6 8-6" />,
    },
    {
      title: en ? "Technical support" : "Support technique",
      desc: en ? "An issue with your duplications? We'll help you fast on Telegram." : "Un souci sur tes duplications ? On t'aide vite sur Telegram.",
      value: "@DuupFlow_Support",
      href: "https://t.me/DuupFlow_Support",
      external: true,
      icon: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
    },
    {
      title: en ? "See how DuupFlow works" : "Vois comment marche DuupFlow",
      desc: en ? "Demos, tutorials and real use cases in video on our YouTube channel." : "Démos, tutos et cas concrets en vidéo sur notre chaîne YouTube.",
      value: "@DuupFlow-France",
      href: "https://www.youtube.com/@DuupFlow-France",
      external: true,
      icon: (
        <>
          <rect x="2.5" y="5.5" width="19" height="13" rx="3.5" />
          <path d="m10 9.5 5 2.5-5 2.5z" />
        </>
      ),
    },
  ];

  return (
    <div className="lunera min-h-screen bg-canvas text-ink">
      <SmoothScroll />
      <NavPill />

      <section className="relative overflow-hidden px-6 pb-24 pt-36 sm:pt-44">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-0 h-[520px]"
          style={{ background: "radial-gradient(60% 100% at 50% 0%, rgb(var(--ds-primary-rgb) / 0.10), transparent 70%)" }} />

        <div className="relative mx-auto max-w-6xl">
          <div className="text-center">
            <Label>Contact</Label>
            <h1 className="mx-auto mt-6 max-w-2xl text-4xl font-semibold text-ink">
              {en ? "A question? We love to help." : "Une question ? On adore aider."}
            </h1>
            <p className="mx-auto mt-5 max-w-lg text-lg leading-relaxed text-ink-muted sm:text-lg">
              {en ? "Write to us anytime — we reply within one business day at most." : "Écris-nous à tout moment — on te répond en un jour ouvré maximum."}
            </p>
          </div>

          <div className="mt-14 grid items-start gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:gap-12">
            {/* Infos de contact */}
            <div className="space-y-4">
              {INFOS.map((it) => (
                <Link key={it.title} href={it.href}
                  {...(it.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className={cardClasses({ interactive: true, className: "group flex items-start gap-4" })}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{it.icon}</svg>
                  </span>
                  <div>
                    <h3 className="text-base font-semibold text-ink">{it.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-muted">{it.desc}</p>
                    <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary">
                      {it.value}
                      <span aria-hidden className="transition-transform group-hover:translate-x-0.5">→</span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>

            {/* Formulaire */}
            <Card padding="none" className="p-7 sm:p-9">
              {sent ? (
                <div className="py-10 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-success/10 ring-1 ring-success/25">
                    <svg viewBox="0 0 24 24" className="h-7 w-7 text-success" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 6 9 17l-5-5" /></svg>
                  </div>
                  <h2 className="text-lg font-semibold text-ink">{t("demoRequest.successTitle")}</h2>
                  <p className="mt-1.5 text-sm text-ink-muted">{t("demoRequest.successDesc")}</p>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-ink">{en ? "Request type" : "Type de demande"}</label>
                    <div className="flex flex-wrap gap-2">
                      {REQUEST_TYPES.map((ty) => {
                        const active = sujet === ty;
                        return (
                          <button key={ty} type="button" onClick={() => setSujet(ty)}
                            aria-pressed={active}
                            className={`rounded-control border px-4 py-2 text-sm font-medium transition ${active ? "border-primary bg-primary/10 text-primary" : "border-line bg-surface text-ink hover:border-line-strong"}`}>
                            {ty}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-ink">{t("demoRequest.firstNameLabel")}</label>
                      <Input value={prenom} onChange={(e) => setPrenom(e.target.value)} placeholder={t("demoRequest.firstNamePlaceholder")} />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-ink">{t("demoRequest.nameLabel")}</label>
                      <Input value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t("demoRequest.namePlaceholder")} />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-ink">{t("demoRequest.emailLabel")}</label>
                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("demoRequest.emailPlaceholder")} />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-ink">{t("demoRequest.messageLabel")}</label>
                    <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t("demoRequest.messagePlaceholder")} rows={5} className="resize-none" />
                  </div>

                  {error && (
                    <p className="rounded-field border border-danger/25 bg-danger/10 px-3 py-2 text-xs text-danger">{error}</p>
                  )}

                  <Button type="submit" fullWidth loading={loading}>
                    {loading ? t("demoRequest.sending") : t("demoRequest.submit")}
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="px-6 pb-24">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="lg:pt-4">
            <Label>FAQ</Label>
            <h2 className="mt-6 text-3xl font-semibold text-ink">
              {en ? <>Your questions,<br className="hidden sm:block" /> our answers.</> : <>Tes questions,<br className="hidden sm:block" /> nos réponses.</>}
            </h2>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-ink-muted">
              {en ? "Can't find your answer? Write to us via the form above." : "Tu ne trouves pas ta réponse ? Écris-nous via le formulaire ci-dessus."}
            </p>
          </div>
          <Card variant="subtle" padding="none" className="p-3 sm:p-4">
            <div className="space-y-3">
              {FAQS.map(([q, a], i) => (
                <div key={i} className="group overflow-hidden rounded-card border border-line bg-surface shadow-1 transition-colors hover:border-primary">
                  <div className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left">
                    <span className="text-base font-medium text-ink">{q}</span>
                    <span className="shrink-0 text-xl leading-none text-ink-muted transition-transform duration-300 group-hover:rotate-45">+</span>
                  </div>
                  <div className="max-h-0 overflow-hidden transition-[max-height] duration-[350ms] ease group-hover:max-h-[320px]">
                    <p className="px-6 pb-6 text-base leading-relaxed text-ink-muted">{a}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </section>

      <Footer />
    </div>
  );
}
