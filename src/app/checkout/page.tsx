"use client";

import { PLAN_PRICES } from "@/lib/pricing-display";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Suspense } from "react";
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";
import { getFpTid } from "@/lib/firstpromoter";
import { Badge, Button, Card, Input, cardClasses } from "@/components/ui";

// Plans en vente. Starter (19 €) n'est plus proposé : un vieux lien
// ?plan=starter retombe sur Solo (même règle que /api/stripe/checkout).
type Plan = "solo" | "pro" | "agency";

// SOLO_FEATURES and PRO_FEATURES moved inside component to use t()

function PlanCard({
  name,
  price,
  badge,
  features,
  selected,
  onSelect,
  tone,
}: {
  name: string;
  price: string;
  badge?: string;
  features: string[];
  selected: boolean;
  onSelect: () => void;
  /** Couleur du plan : token du design system (primary / accent). */
  tone: "primary" | "accent";
}) {
  const { t } = useTranslation();
  const toneText = tone === "accent" ? "text-accent" : "text-primary";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cardClasses({
        interactive: true,
        className: `relative flex-1 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 ${selected ? "duup-choix--on" : ""}`,
      })}
    >
      {badge && (
        <Badge variant="accent" className="absolute top-4 right-4 uppercase tracking-wide">
          {badge}
        </Badge>
      )}

      {/* Selected indicator */}
      <div
        className={`absolute top-4 left-4 h-4 w-4 rounded-full border-2 flex items-center justify-center transition-all ${
          selected ? "border-primary bg-primary" : "border-line-strong bg-transparent"
        }`}
      >
        {selected && (
          <svg className="h-2 w-2 text-white" viewBox="0 0 8 8" fill="currentColor">
            <path d="M1 4l2 2 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" />
          </svg>
        )}
      </div>

      <div className="mt-6 mb-3">
        <p className={`text-xs font-semibold tracking-[0.14em] uppercase mb-1 ${toneText}`}>
          Plan {name}
        </p>
        <div className="flex items-baseline gap-1">
          <span className="text-4xl font-bold text-ink">{price}</span>
          <span className="text-ink-muted text-sm">{t("common.perMonth")}</span>
        </div>
      </div>

      <div className="h-px bg-line mb-4" />

      <ul className="space-y-2">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2.5 text-xs text-ink-muted">
            <svg
              className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${toneText}`}
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <path d="M3 8l4 4 6-7" />
            </svg>
            {f}
          </li>
        ))}
      </ul>
    </button>
  );
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planParam = searchParams.get("plan");
  // Intervalle choisi sur la page pricing, transmis de bout en bout.
  const yearlyBilling = searchParams.get("billing") === "yearly";
  const defaultPlan: Plan =
    planParam === "solo" || planParam === "starter" ? "solo" : planParam === "agency" ? "agency" : "pro";
  // When the user reaches /checkout with an explicit ?plan= (i.e. straight
  // out of onboarding, plan already chosen on the pricing page) we skip the
  // re-selection screen and fire the Stripe redirect immediately.
  const skipSelection = planParam === "starter" || planParam === "solo" || planParam === "pro" || planParam === "agency";
  const { t, locale } = useTranslation();

  const SOLO_FEATURES = [
    t("tarifs.soloFeature1"),
    t("tarifs.soloFeature2"),
    t("tarifs.soloFeature3"),
    t("tarifs.tokensSolo"),
    t("tarifs.soloFeature4"),
    t("tarifs.soloFeature6"),
    t("tarifs.soloFeature7"),
  ];

  const PRO_FEATURES = [
    t("tarifs.proIncludesSolo"),
    t("tarifs.proFeature1"),
    t("tarifs.proFeature2"),
    t("tarifs.proFeature3"),
    t("tarifs.featTexts"),
    t("tarifs.featFastEdit"),
    t("tarifs.tokensPro"),
    t("tarifs.proFeature6"),
    t("tarifs.proFeature7"),
    t("tarifs.featWorkspacesPro"),
    t("tarifs.featRoles"),
    t("tarifs.proFeature9"),
  ];

  const AGENCY_FEATURES = [
    t("tarifs.agencyFeature1"),
    t("tarifs.tokensAgency"),
    t("tarifs.agencyFeature2"),
    t("tarifs.featWorkspacesAgency"),
    t("tarifs.agencyOnboarding"),
  ];

  const [selectedPlan, setSelectedPlan] = useState<Plan>(defaultPlan);
  const [loading, setLoading] = useState(false);
  const [autoLaunching, setAutoLaunching] = useState(skipSelection);
  const autoFired = useRef(false);
  const [error, setError] = useState("");
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoState, setPromoState] = useState<"idle" | "validating" | "valid" | "invalid">("idle");
  const [promoMessage, setPromoMessage] = useState("");

  // Stamp reached_paywall_at once, the moment the paywall mounts (before the
  // auto-launch redirect in the skip-selection case). keepalive lets the ping
  // finish even as the browser navigates to Stripe. Server-side write is
  // write-once, so re-mounts are harmless.
  useEffect(() => {
    fetch("/api/paywall-reached", { method: "POST", keepalive: true }).catch(() => {});
  }, []);

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (ref) {
      // Le lien d'affiliation sert UNIQUEMENT au tracking (clic + commission
      // partenaire). La réduction filleul n'est PAS appliquée automatiquement :
      // le filleul doit saisir lui-même le code promo au checkout pour l'obtenir.
      localStorage.setItem("duupflow_ref", ref.toUpperCase());
    }

    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Straight-to-Stripe when the plan is already chosen (post-onboarding).
  // Fires once; on any error we fall back to the manual selection screen.
  useEffect(() => {
    if (!skipSelection || autoFired.current) return;
    autoFired.current = true;
    handleCheckout();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function validatePromoCode(code: string) {
    if (!code.trim()) { setPromoState("idle"); setPromoMessage(""); return; }
    setPromoState("validating");
    try {
      const res = await fetch(`/api/promo/validate?code=${encodeURIComponent(code.trim().toUpperCase())}`);
      const data = await res.json();
      if (data.valid) {
        setPromoState("valid");
        setPromoMessage(data.message ?? t("checkout.promoValid"));
        localStorage.setItem("duupflow_ref", code.trim().toUpperCase());
      } else {
        setPromoState("invalid");
        setPromoMessage(t("checkout.promoInvalid"));
      }
    } catch {
      setPromoState("idle");
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push(publicPath(locale, "/login"));
  }

  async function handleCheckout() {
    setLoading(true);
    setError("");
    try {
      const affiliateCode = localStorage.getItem("duupflow_ref") ?? undefined;
      // Code promo saisi à l'étape onboarding (auto-launch) ou dans le champ manuel.
      const storedPromo = localStorage.getItem("duupflow_promo") ?? undefined;
      const validPromo = (promoState === "valid" ? promoInput.trim().toUpperCase() : undefined) ?? storedPromo;
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan: selectedPlan,
          billing: yearlyBilling ? "yearly" : "monthly",
          locale,
          affiliate_code: affiliateCode,
          ...(validPromo ? { promo_code: validPromo } : {}),
          ...(getFpTid() ? { fp_tid: getFpTid() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        setError(data.error ?? t("checkout.sessionError"));
        setLoading(false);
        setAutoLaunching(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError(t("checkout.networkError"));
      setLoading(false);
      setAutoLaunching(false);
    }
  }

  const basePrice = yearlyBilling
    ? `${PLAN_PRICES[selectedPlan].yearlyPerMonth}€`
    : `${PLAN_PRICES[selectedPlan].monthly}€`;
  // Agence : pas de montant promo affiché — Stripe applique la remise réelle.
  const discountedPrice = selectedPlan === "agency" ? basePrice : selectedPlan === "solo" ? "29€" : "89€";
  // Les montants promo affichés (14/29/89€) sont calés sur le MENSUEL — en
  // annuel on affiche le prix annuel plein, Stripe applique la remise réelle.
  const price = promoState === "valid" && !yearlyBilling ? discountedPrice : basePrice;

  // Post-onboarding: plan already chosen → show a redirect loader while we
  // hand off to Stripe, instead of the plan re-selection screen.
  if (autoLaunching) {
    return (
      <div className="w-full max-w-md relative text-center">
        <div className="mb-8">
          <span className="text-2xl font-bold tracking-tight text-ink">Duup</span>
          <span className="text-2xl font-bold tracking-tight dash-flow">Flow</span>
        </div>
        <div
          className="h-10 w-10 mx-auto rounded-full border-2 border-line border-t-primary animate-spin"
          aria-hidden
        />
        <p className="mt-6 text-sm font-medium text-ink">{t("checkout.redirecting")}</p>
        <p className="mt-1.5 text-xs text-ink-muted">{t("checkout.securePayment")}</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl relative">
      {/* Logo */}
      <div className="text-center mb-10">
        <Link href="/">
          <span className="text-2xl font-bold tracking-tight text-ink">Duup</span>
          <span className="text-2xl font-bold tracking-tight dash-flow">Flow</span>
        </Link>
      </div>

      <Card padding="lg" className="shadow-2">
        {/* Header */}
        <div className="text-center mb-7">
          <div className="flex justify-center mb-5">
            <Badge variant="primary" icon={<span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />}>
              {t("checkout.badge")}
            </Badge>
          </div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">
            {t("checkout.title")}
          </h1>
          <p className="text-ink-muted text-sm mt-1">{t("checkout.subtitle")}</p>
        </div>

        {/* Plan cards */}
        <div className="flex flex-col sm:flex-row gap-4 mb-7">
          <PlanCard
            name="Solo"
            price={`${PLAN_PRICES.solo.monthly}€`}
            features={SOLO_FEATURES}
            selected={selectedPlan === "solo"}
            onSelect={() => setSelectedPlan("solo")}
            tone="primary"
          />
          <PlanCard
            name="Pro"
            price={`${PLAN_PRICES.pro.monthly}€`}
            badge={t("checkout.popular")}
            features={PRO_FEATURES}
            selected={selectedPlan === "pro"}
            onSelect={() => setSelectedPlan("pro")}
            tone="accent"
          />
          <PlanCard
            name={t("checkout.planAgency")}
            price={`${PLAN_PRICES.agency.monthly}€`}
            features={AGENCY_FEATURES}
            selected={selectedPlan === "agency"}
            onSelect={() => setSelectedPlan("agency")}
            tone="primary"
          />
        </div>

        {/* Champ code promo */}
        <div className="mb-5">
          <div className="flex gap-2">
            <Input
              type="text"
              value={promoInput}
              onChange={(e) => {
                setPromoInput(e.target.value.toUpperCase());
                setPromoState("idle");
                setPromoMessage("");
              }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); validatePromoCode(promoInput); } }}
              placeholder={t("checkout.promoPlaceholder")}
              invalid={promoState === "invalid"}
              className={`flex-1 ${promoState === "valid" ? "border-success" : ""}`}
            />
            <Button
              variant="secondary"
              onClick={() => validatePromoCode(promoInput)}
              disabled={promoState === "validating" || !promoInput.trim()}
              loading={promoState === "validating"}
            >
              {promoState === "validating" ? "..." : t("checkout.promoApply")}
            </Button>
          </div>
          {promoMessage && (
            <p className={`text-xs mt-1.5 ${promoState === "valid" ? "text-success" : "text-danger"}`}>
              {promoState === "valid" && "✓ "}{promoMessage}
            </p>
          )}
        </div>

        {error && (
          <p className="text-xs text-danger bg-danger/[0.08] border border-danger/20 rounded-control px-3 py-2 mb-4">
            {error}
          </p>
        )}

        {/* CTA */}
        <Button
          variant="special"
          fullWidth
          onClick={handleCheckout}
          disabled={loading}
        >
          {loading
            ? t("checkout.redirecting")
            : promoState === "valid"
            ? t("checkout.subscribePromo", { basePrice, discountedPrice })
            : t("checkout.subscribe", { plan: selectedPlan === "agency" ? t("checkout.planAgency") : selectedPlan === "solo" ? t("checkout.planSolo") : t("checkout.planPro"), price })}
        </Button>

        <p className="text-center text-xs text-ink-muted mt-4">
          {t("checkout.securePayment")}
        </p>
      </Card>

      <p className="text-center text-xs text-ink-muted mt-6">
        {userEmail ? (
          <>
            {t("checkout.connectedAs")} <span className="text-ink">{userEmail}</span>
            {" · "}
            <button
              onClick={handleSignOut}
              className="text-primary hover:underline cursor-pointer"
            >
              {t("checkout.changeAccount")}
            </button>
          </>
        ) : (
          <>
            {t("checkout.hasActiveAccount")}{" "}
            <Link href="/login" className="text-primary hover:underline">
              {t("checkout.login")}
            </Link>
          </>
        )}
      </p>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-subtle px-6 py-10">
      <Suspense fallback={null}>
        <CheckoutContent />
      </Suspense>
    </main>
  );
}
