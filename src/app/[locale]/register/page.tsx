"use client";

import { createClient } from "@/lib/supabase/client";
import { useState, useEffect } from "react";
import Image from "next/image";
import Link from "@/components/LocaleLink";
import { useTranslation } from "@/lib/i18n/context";
import AuthBrandPanel from "@/components/AuthBrandPanel";
import { Brand } from "@/components/landing/shell";
import LanguageSwitch from "@/components/LanguageSwitch";
import { Button, Input } from "@/components/ui";
import { isPaidPlan } from "@/lib/plans";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

export default function RegisterPage() {
  const supabase = createClient();
  const { t, locale } = useTranslation();

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // null = deciding (avoids a flash), true = show form.
  const [allowed, setAllowed] = useState<boolean | null>(null);

  // Two signup flavours share this screen:
  //   • /register?plan=starter|solo|pro → paid signup, the plan is persisted so
  //     the Stripe paywall applies right after onboarding.
  //   • /register (no plan, e.g. the landing's "Commencer" button) → FREE
  //     account: the user explores the whole app, every production action is
  //     locked behind a plan (see src/lib/free-plan.ts). Any plan left over from
  //     an earlier pricing visit is cleared so it can't turn this free signup
  //     into a paid one.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const plan = params.get("plan");
    if (isPaidPlan(plan)) {
      localStorage.setItem("duupflow_selected_plan", plan);
      // Intervalle de facturation choisi sur la page pricing (annuel/mensuel).
      localStorage.setItem("duupflow_selected_billing", params.get("billing") === "yearly" ? "yearly" : "monthly");
    } else {
      localStorage.removeItem("duupflow_selected_plan");
      localStorage.removeItem("duupflow_selected_billing");
    }
    setAllowed(true);
  }, []);

  // Carry the chosen plan THROUGH the auth round-trip in the callback URL.
  // localStorage alone is lost when a magic link is opened in another browser
  // (e.g. a webmail tab) — which let users reach the app without the paywall.
  function authCallbackUrl() {
    const params = new URLSearchParams(window.location.search);
    const p = params.get("plan") ?? localStorage.getItem("duupflow_selected_plan");
    const b = params.get("billing") ?? localStorage.getItem("duupflow_selected_billing");
    const yearly = b === "yearly" ? "&billing=yearly" : "";
    const q = isPaidPlan(p) ? `?plan=${p}${yearly}` : "";
    return `${window.location.origin}/auth/callback${q}`;
  }

  async function handleGoogle() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: authCallbackUrl() },
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    // Server-side route enforces the disposable-email block before sending
    // the magic link (can't be bypassed from the client).
    const res = await fetch("/api/auth/otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        emailRedirectTo: authCallbackUrl(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setError(data.error || "Une erreur est survenue. Réessaie.");
    else setSent(true);
    setLoading(false);
  }

  // Render an empty shell until the plan is resolved (no flash).
  if (allowed !== true) {
    return <div className="min-h-screen bg-canvas" />;
  }

  return (
    <div className="lunera min-h-screen flex bg-canvas text-ink">
      {/* ── LEFT — Form ── */}
      <div className="flex-1 flex flex-col justify-between px-8 py-10 max-w-xl">
        {/* Logo — mark + wordmark */}
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/logo-mark.png" alt="DuupFlow" width={64} height={64} priority className="h-8 w-8 object-contain" />
            <Brand className="text-xl font-bold tracking-tight text-ink" />
          </Link>
          <LanguageSwitch variant="light" />
        </div>

        {/* Form area */}
        <div className="w-full max-w-sm mx-auto">
          {sent ? (
            <div className="text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-card border border-primary/20 bg-primary/10">
                <svg viewBox="0 0 24 24" className="h-7 w-7 text-primary" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                  <polyline points="22,6 12,13 2,6" />
                </svg>
              </div>
              <div>
                <h2 className="text-xl font-bold text-ink mb-1">{t("register.checkEmail")}</h2>
                <p className="text-ink-muted text-sm">
                  {t("register.linkSent")}{" "}
                  <span className="text-ink font-medium">{email}</span>
                </p>
              </div>
              <p className="text-ink-muted text-xs">{t("register.expiresIn")}</p>
              <button
                onClick={() => { setSent(false); setEmail(""); }}
                className="text-sm text-primary hover:underline"
              >
                {t("register.useOtherAddress")}
              </button>
            </div>
          ) : (
            <>
              <div className="mb-8">
                <h1 className="text-2xl font-bold text-ink mb-1.5">{t("register.title")}</h1>
                <p className="text-ink-muted text-sm">{t("register.subtitle")}</p>
              </div>

              {/* Google */}
              <Button
                variant="secondary"
                fullWidth
                onClick={handleGoogle}
                leftIcon={<GoogleIcon />}
                className="mb-5"
              >
                {t("register.googleButton")}
              </Button>

              {/* OR divider */}
              <div className="flex items-center gap-3 mb-5">
                <div className="flex-1 h-px bg-line" />
                <span className="text-xs text-ink-muted uppercase tracking-wider">{t("register.or")}</span>
                <div className="flex-1 h-px bg-line" />
              </div>

              {/* Email form */}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-ink mb-1.5">{t("register.emailLabel")}</label>
                  <Input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t("register.emailPlaceholder")}
                  />
                </div>

                {error && (
                  <div className="rounded-field px-4 py-2.5 text-xs bg-danger/10 border border-danger/25 text-danger">
                    {error}
                  </div>
                )}

                <Button type="submit" variant="special" fullWidth loading={loading}>
                  {loading ? t("register.submitting") : t("register.submitButton")}
                </Button>

                <p className="text-xs text-ink-muted text-center">
                  {t("register.termsText")}{" "}
                  <Link href="/legal/terms" className="text-primary hover:underline">{t("register.cgu")}</Link>
                  {" "}{t("register.and")}{" "}
                  <Link href="/legal/privacy" className="text-primary hover:underline">{t("register.privacy")}</Link>
                </p>
              </form>

              <p className="text-center text-sm text-ink-muted mt-6">
                {t("register.hasAccount")}{" "}
                <Link href="/login" className="font-medium text-primary hover:underline">
                  {t("register.login")}
                </Link>
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-4 text-xs text-ink-muted">
          <Link href="/legal" className="hover:text-ink transition">{t("common.mentionsLegales")}</Link>
          <span>·</span>
          <Link href="/legal/privacy" className="hover:text-ink transition">{t("common.confidentialite")}</Link>
        </div>
      </div>

      {/* ── RIGHT — Brand panel (rounded-field, shared with onboarding) ── */}
      <AuthBrandPanel />
    </div>
  );
}
