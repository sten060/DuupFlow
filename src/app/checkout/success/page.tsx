"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Button, Card } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/i18n/context";

type Status = "checking" | "waiting" | "ready" | "unauthenticated" | "error";

function CheckoutSuccessContent() {
  const searchParams = useSearchParams();
  const { t } = useTranslation();
  const [status, setStatus] = useState<Status>("checking");
  const [debugInfo, setDebugInfo] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let attempts = 0;
    const MAX_ATTEMPTS = 24; // 24 × 1.5s = 36s max
    const sessionId = searchParams.get("session_id");
    let stripeConfirmed = false;

    async function checkAndRedirect() {
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        setStatus("unauthenticated");
        return;
      }

      setStatus("waiting");

      // Vérification directe via Stripe si on a un session_id.
      if (sessionId) {
        try {
          const res = await fetch("/api/stripe/verify-session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId }),
          });
          const data = await res.json();

          if (res.ok && data.paid) {
            stripeConfirmed = true;
            setStatus("ready");
            // Ne pas rediriger tout de suite — le polling confirme que la DB est à jour.
          } else {
            // Garder l'info de debug visible pour diagnostiquer
            const reason = data.error ?? data.payment_status ?? `HTTP ${res.status}`;
            setDebugInfo(`verify-session: ${reason}`);
            console.error("[success] verify-session failed:", data);
          }
        } catch (err) {
          setDebugInfo(`verify-session fetch error: ${err}`);
        }
      }

      async function poll() {
        attempts++;
        const { data: profile } = await supabase
          .from("profiles")
          .select("has_paid, is_guest")
          .eq("id", user!.id)
          .single();

        const hasAccess = profile?.has_paid === true || profile?.is_guest === true;

        if (hasAccess) {
          setStatus("ready");
          window.location.href = "/dashboard";
          return;
        }

        if (attempts < MAX_ATTEMPTS) {
          setTimeout(poll, 1500);
        } else {
          if (stripeConfirmed) {
            window.location.href = "/dashboard";
          } else {
            setStatus("error");
          }
        }
      }

      poll();
    }

    checkAndRedirect();
  }, []);

  return (
    <Card padding="lg" className="w-full max-w-md text-center relative shadow-2">
      <div className="mb-10 flex items-center justify-center gap-2.5">
        <img src="/logo-mark.png" alt="" className="h-8 w-8 object-contain" />
        <span className="text-xl font-bold tracking-tight"><span className="text-ink">Duup</span><span className="dash-flow">Flow</span></span>
      </div>
      {status === "unauthenticated" ? (
        <>
          <div className="mx-auto mb-8 h-20 w-20 rounded-full flex items-center justify-center border border-success/25 bg-success/10">
            <svg viewBox="0 0 24 24" className="h-9 w-9 text-success" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-ink tracking-tight mb-3">
            {t("checkout.successTitle")}
          </h1>
          <p className="text-ink-muted text-sm mb-8 leading-relaxed">
            {t("checkout.loginToAccess")}
          </p>
          <Button href="/login" fullWidth>
            {t("checkout.loginButton")}
          </Button>
        </>
      ) : status === "error" ? (
        <>
          <div className="mx-auto mb-8 h-20 w-20 rounded-full flex items-center justify-center border border-danger/35 bg-danger/10">
            <svg viewBox="0 0 24 24" className="h-9 w-9 text-danger" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold text-ink tracking-tight mb-3">
            {t("checkout.activationPending")}
          </h1>
          <p className="text-ink-muted text-sm mb-2 leading-relaxed">
            {t("checkout.activationPendingDesc")}
          </p>
          {debugInfo && (
            <p className="text-danger text-xs mb-6 font-mono bg-danger/10 rounded-field px-3 py-2">
              {debugInfo}
            </p>
          )}
          <p className="text-ink-muted text-xs mb-6">
            {t("checkout.copyAndContact")}
          </p>
          <Button fullWidth onClick={() => { window.location.reload(); }}>
            {t("checkout.retry")}
          </Button>
        </>
      ) : (
        <>
          <div className="mx-auto mb-8 h-20 w-20 rounded-full flex items-center justify-center border border-success/25 bg-success/10">
            <svg viewBox="0 0 24 24" className="h-9 w-9 text-success" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>

          <h1 className="text-3xl font-bold text-ink tracking-tight mb-3">
            {t("checkout.successTitle")}
          </h1>
          <p className="text-ink-muted text-sm mb-8 leading-relaxed">
            {t("checkout.successSubtitle")}
          </p>

          <Button fullWidth className="mb-4" onClick={() => { window.location.href = "/dashboard"; }}>
            {t("checkout.goToDashboard")}
          </Button>

          <p className="text-xs text-ink-muted">
            {status === "ready"
              ? t("checkout.redirectionInProgress")
              : t("checkout.activationInProgress")}
          </p>
        </>
      )}
    </Card>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-subtle px-6">
      <Suspense fallback={null}>
        <CheckoutSuccessContent />
      </Suspense>
    </main>
  );
}
