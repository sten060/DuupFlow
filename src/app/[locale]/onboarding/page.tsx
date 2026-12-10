"use client";

import { useState, useEffect, Suspense } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";
import { flushAcquisition } from "@/lib/acquisition";
import { getFpTid } from "@/lib/firstpromoter";
import AuthBrandPanel from "@/components/AuthBrandPanel";
import { Brand } from "@/components/landing/shell";
import { Badge, Button, Input } from "@/components/ui";
import { isPaidPlan } from "@/lib/plans";
import PlatformLogo from "@/components/onboarding/PlatformLogo";
import AnalyzeStep from "@/components/onboarding/AnalyzeStep";

// Multi-step wizard for first-time signup — mirrors the register screen layout
// (form on the left, brand panel on the right).
//
//   identity  : firstName + agencyName (firstName-only for guests)
//   platforms : multi-select target social platforms (with their logos)
//   volume    : slider — approximate pieces of content posted per week
//   analyze   : animated recap (agency, logos, volume), auto-advances — no question
//   source    : single-select acquisition channel
//   promo     : paid signups only — the moment Stripe is launched
//
// Guests only get `identity`. Free signups (no plan picked — the landing's
// "Commencer" button) stop after `source` and land on a free account.

type Platform =
  | "instagram" | "threads" | "reddit" | "tiktok" | "x"
  | "youtube"   | "facebook" | "linkedin" | "snapchat" | "other";

type Source =
  | "youtube" | "telegram" | "friend" | "already_knew"
  | "tiktok"  | "instagram" | "google" | "ai" | "other";

const PLATFORMS: { id: Platform; key: string }[] = [
  { id: "instagram", key: "onboarding.platformInstagram" },
  { id: "tiktok",    key: "onboarding.platformTiktok" },
  { id: "youtube",   key: "onboarding.platformYoutube" },
  { id: "threads",   key: "onboarding.platformThreads" },
  { id: "x",         key: "onboarding.platformX" },
  { id: "facebook",  key: "onboarding.platformFacebook" },
  { id: "reddit",    key: "onboarding.platformReddit" },
  { id: "snapchat",  key: "onboarding.platformSnapchat" },
  { id: "other",     key: "onboarding.platformOther" },
];

/* Volume de publication par semaine (curseur). L'id est enregistré tel quel
   dans profiles.onboarding_weekly_volume (migration 066). */
const VOLUME_TIERS: { id: string; label: string }[] = [
  { id: "15-30",     label: "15–30" },
  { id: "30-60",     label: "30–60" },
  { id: "60-120",    label: "60–120" },
  { id: "120-250",   label: "120–250" },
  { id: "250-500",   label: "250–500" },
  { id: "500-1000",  label: "500–1 000" },
  { id: "1000-2000", label: "1 000–2 000" },
  { id: "2000+",     label: "2 000+" },
];

type StepId = "identity" | "platforms" | "volume" | "analyze" | "source" | "promo";

const SOURCES: { id: Source; key: string }[] = [
  { id: "youtube",      key: "onboarding.sourceYoutube" },
  { id: "instagram",    key: "onboarding.sourceInstagram" },
  { id: "telegram",     key: "onboarding.sourceTelegram" },
  { id: "friend",       key: "onboarding.sourceFriend" },
  { id: "google",       key: "onboarding.sourceGoogle" },
  { id: "ai",           key: "onboarding.sourceAi" },
  { id: "already_knew", key: "onboarding.sourceAlready" },
  { id: "other",        key: "onboarding.sourceOther" },
];

// Icône de chaque réponse « Comment as-tu connu DuupFlow ? » — logos de marque
// en couleur, pictos simples pour les réponses génériques.
function SourceIcon({ id }: { id: Source }) {
  const box = "h-[18px] w-[18px] shrink-0";
  const line = { fill: "none", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (id) {
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={box}>
          <rect x="1.5" y="5" width="21" height="14" rx="4" fill="#FF0000" />
          <path d="M10 9.2v5.6l4.8-2.8z" fill="#fff" />
        </svg>
      );
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className={box}>
          <defs>
            <linearGradient id="ob-ig" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#FEDA75" />
              <stop offset=".35" stopColor="#FA7E1E" />
              <stop offset=".65" stopColor="#D62976" />
              <stop offset="1" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ob-ig)" />
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="#fff" strokeWidth="1.9" />
          <circle cx="17.3" cy="6.7" r="1.2" fill="#fff" />
        </svg>
      );
    case "telegram":
      return (
        <svg viewBox="0 0 24 24" className={box}>
          <circle cx="12" cy="12" r="11" fill="#29A9EB" />
          <path d="M6.3 11.7l9.9-3.9c.5-.2.9.1.8.7l-1.7 7.9c-.1.5-.5.7-.9.4l-2.6-1.9-1.3 1.2c-.1.1-.3.2-.5.2l.2-2.7 4.8-4.4c.2-.2 0-.3-.3-.1l-6 3.8-2.5-.8c-.5-.2-.5-.5.1-.7z" fill="#fff" />
        </svg>
      );
    case "google":
      return (
        <svg viewBox="0 0 48 48" className={box}>
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
      );
    case "friend":
      return (
        <svg viewBox="0 0 24 24" className={`${box} text-success`} stroke="currentColor" {...line}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "ai":
      return (
        <svg viewBox="0 0 24 24" className={`${box} text-accent`} fill="currentColor">
          <path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9z" />
          <path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
        </svg>
      );
    case "already_knew":
      return (
        <svg viewBox="0 0 24 24" className={`${box} text-danger`} stroke="currentColor" {...line}>
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={`${box} text-ink-muted`} fill="currentColor">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      );
  }
}

function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isGuest = searchParams.get("type") === "guest";
  // Retour depuis l'annulation du paiement Stripe : on rouvre directement
  // l'étape "code promo / payer" (le profil est déjà enregistré, pas de re-save).
  const cancelled = searchParams.get("paywall") === "cancelled";
  const { t, locale } = useTranslation();

  // Paid signup = a plan was picked on the pricing page (URL or localStorage).
  // Otherwise it's a FREE signup: no promo/payment step, straight to the app.
  const planParam = searchParams.get("plan");
  const [paidSignup, setPaidSignup] = useState(
    cancelled || isPaidPlan(planParam),
  );

  const STEPS: StepId[] = isGuest
    ? ["identity"]
    : ["identity", "platforms", "volume", "analyze", "source", ...(paidSignup ? ["promo" as const] : [])];
  const TOTAL_STEPS = STEPS.length;
  // Étapes « questions » (l'écran d'analyse n'est pas compté dans « Étape n sur N »).
  const QUESTION_STEPS = STEPS.filter((s) => s !== "analyze");

  const [step, setStep] = useState(cancelled && !isGuest ? 5 : 0);
  const cur: StepId = STEPS[Math.min(step, STEPS.length - 1)];
  const [volume, setVolume] = useState(2);
  // Le volume n'est envoyé que si la question a été posée dans cette session :
  // à la reprise après annulation du paiement, on saute directement au code
  // promo et on ne doit pas écraser la vraie réponse par la valeur par défaut.
  const [volumeAnswered, setVolumeAnswered] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [source, setSource] = useState<Source | null>(null);
  const [promo, setPromo] = useState("");
  const [promoState, setPromoState] = useState<"idle" | "validating" | "valid" | "invalid">("idle");
  const [promoMsg, setPromoMsg] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const supabase = createClient();

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push(publicPath(locale, "/login")); return; }
      // Pré-remplir depuis le profil existant (reprise après annulation /
      // reconnexion) pour que « Retour » réaffiche les infos déjà saisies.
      if (!isGuest) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("first_name, agency_name, onboarding_platforms, onboarding_source")
          .eq("id", user.id)
          .single();
        if (profile) {
          if (profile.first_name) setFirstName(profile.first_name as string);
          if (profile.agency_name) setAgencyName(profile.agency_name as string);
          if (Array.isArray(profile.onboarding_platforms) && profile.onboarding_platforms.length)
            setPlatforms(profile.onboarding_platforms as Platform[]);
          if (profile.onboarding_source) setSource(profile.onboarding_source as Source);
        }
      }
    })();
    // Recover the chosen plan carried through the auth link (?plan=solo|pro).
    // Critical when a magic link is opened in another browser: localStorage was
    // empty there, so without this the paywall was silently skipped.
    const p = searchParams.get("plan");
    if (isPaidPlan(p)) {
      localStorage.setItem("duupflow_selected_plan", p);
      // L'intervalle (annuel/mensuel) voyage avec le plan dans l'URL d'auth.
      if (searchParams.get("billing") === "yearly") {
        localStorage.setItem("duupflow_selected_billing", "yearly");
      }
    } else if (!isGuest) {
      // No plan in the URL: a plan stored by /register?plan= (same browser)
      // still makes it a paid signup; otherwise it's a free account.
      const stored = localStorage.getItem("duupflow_selected_plan");
      if (isPaidPlan(stored)) setPaidSignup(true);
    }
  }, []);

  function togglePlatform(id: Platform) {
    setPlatforms((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  }

  // Valide un code promo/partenaire et le stocke pour l'appliquer au paiement.
  async function validatePromo() {
    const code = promo.trim().toUpperCase();
    if (!code) {
      setPromoState("idle");
      setPromoMsg("");
      localStorage.removeItem("duupflow_promo");
      return;
    }
    setPromoState("validating");
    try {
      const res = await fetch(`/api/promo/validate?code=${encodeURIComponent(code)}`);
      const data = await res.json();
      if (data.valid) {
        setPromoState("valid");
        setPromoMsg(data.message ?? (locale === "en" ? "Code applied ✓" : "Code appliqué ✓"));
        localStorage.setItem("duupflow_promo", code);
      } else {
        setPromoState("invalid");
        setPromoMsg(locale === "en" ? "Invalid or expired code" : "Code invalide ou expiré");
        localStorage.removeItem("duupflow_promo");
      }
    } catch {
      setPromoState("idle");
    }
  }

  function validateAndNext() {
    setError("");
    if (cur === "identity") {
      if (!firstName.trim()) {
        setError(t("onboarding.firstNameRequired"));
        return;
      }
      if (!isGuest && !agencyName.trim()) {
        setError(t("onboarding.agencyRequired"));
        return;
      }
    } else if (cur === "platforms") {
      if (platforms.length === 0) {
        setError(t("onboarding.platformsRequired"));
        return;
      }
    } else if (cur === "source") {
      if (!source) {
        setError(t("onboarding.sourceRequired"));
        return;
      }
    } else if (cur === "promo") {
      // Code promo optionnel : s'il est saisi mais pas encore validé, on invite
      // à cliquer sur « Appliquer » pour ne pas perdre la réduction en silence.
      if (promo.trim() && promoState !== "valid") {
        setError(locale === "en"
          ? "Click “Apply” to use your code, or clear the field to continue."
          : "Clique sur « Appliquer » pour utiliser ton code, ou vide le champ pour continuer.");
        return;
      }
    }

    if (cur === "volume") setVolumeAnswered(true);

    if (isGuest && step === 0) { void submit(); return; }
    if (step < TOTAL_STEPS - 1) { setStep((s) => s + 1); return; }

    // Free signup: the source step is the last one — create the account.
    if (!paidSignup) { void submit(); return; }

    // Dernière étape (code promo / payer).
    if (cancelled && (!firstName.trim() || !agencyName.trim())) {
      // Reprise après annulation, profil pas (encore) rechargé : on relance juste
      // le paiement sans réécrire le profil.
      void launchCheckout();
      return;
    }
    // Profil complet (nouvel onboarding ou reprise avec infos rechargées) :
    // on (re)sauvegarde via upsert, puis on lance le paiement.
    void submit();
  }

  // Lance Stripe directement (chargement sur cette page, sans passer par une
  // page /checkout intermédiaire). Le code promo saisi est appliqué au paiement.
  async function launchCheckout() {
    setLoading(true);
    setError("");
    try {
      const plan = localStorage.getItem("duupflow_selected_plan") ?? searchParams.get("plan") ?? "pro";
      const billing =
        (localStorage.getItem("duupflow_selected_billing") ?? searchParams.get("billing")) === "yearly"
          ? "yearly"
          : "monthly";
      const affiliateCode = localStorage.getItem("duupflow_ref") ?? undefined;
      const storedPromo = localStorage.getItem("duupflow_promo") ?? undefined;
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan,
          billing,
          locale,
          affiliate_code: affiliateCode,
          ...(storedPromo ? { promo_code: storedPromo } : {}),
          ...(getFpTid() ? { fp_tid: getFpTid() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setError(data.error ?? (locale === "en" ? "Payment error, please try again." : "Erreur de paiement, réessaie."));
        setLoading(false);
        return;
      }
      window.location.href = data.url;
    } catch {
      setError(locale === "en" ? "Network error." : "Erreur réseau.");
      setLoading(false);
    }
  }

  async function submit() {
    setLoading(true);
    setError("");

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push(publicPath(locale, "/login")); return; }

    if (isGuest) {
      const res = await fetch("/api/onboarding/guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName: firstName.trim(), userId: user.id }),
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? t("onboarding.profileError"));
        setLoading(false);
        return;
      }
    } else {
      const affiliateCode = localStorage.getItem("duupflow_ref") ?? undefined;
      // The paid plan picked on the pricing page (?plan=solo|pro). Persisted
      // server-side so the checkout paywall survives logout: a user who quits
      // before paying stays gated and resumes at checkout on next login.
      const stored = localStorage.getItem("duupflow_selected_plan");
      const selectedPlan = paidSignup && stored ? stored : undefined;
      const res = await fetch("/api/onboarding/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          agencyName: agencyName.trim(),
          affiliateCode,
          platforms,
          ...(volumeAnswered ? { weeklyVolume: VOLUME_TIERS[volume].id } : {}),
          source,
          selectedPlan,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? t("onboarding.profileError"));
        setLoading(false);
        return;
      }
    }

    // First-touch acquisition flush — fire-and-forget. Errors are swallowed
    // inside flushAcquisition so they can never block the redirect.
    void flushAcquisition(supabase, user.id);

    if (isGuest || !paidSignup) {
      // Invités et comptes gratuits : petite page de bienvenue → dashboard.
      sessionStorage.setItem("welcome_first_name", firstName.trim());
      if (isGuest) sessionStorage.setItem("welcome_is_guest", "1");
      router.push(publicPath(locale, "/onboarding/welcome"));
    } else {
      // Comptes payants : l'étape "code promo" EST le moment du paiement.
      // On lance Stripe directement depuis cette page (chargement affiché),
      // sans page /checkout intermédiaire à l'ancien design.
      await launchCheckout();
    }
  }

  const isLast = step === TOTAL_STEPS - 1;
  const en = locale === "en";
  const STEP_LABEL: Record<StepId, string> = {
    identity: t("onboarding.stepIdentity"),
    platforms: t("onboarding.stepPlatforms"),
    volume: en ? "Volume" : "Volume",
    analyze: "",
    source: t("onboarding.stepSource"),
    promo: en ? "Promo code" : "Code promo",
  };
  const questionIndex = QUESTION_STEPS.indexOf(cur);

  const leftTitle =
    cur === "identity"
      ? (isGuest ? t("onboarding.joinWorkspace") : t("onboarding.createSpace"))
      : cur === "platforms"
        ? t("onboarding.platformsTitle")
        : cur === "volume"
          ? (en ? "How much will you post each week?" : "Combien de contenus vas-tu publier par semaine ?")
        : cur === "source"
          ? t("onboarding.sourceTitle")
          : (cancelled
              ? (locale === "en" ? "Resume your payment" : "Reprends ton paiement")
              : (locale === "en" ? "Got a promo code?" : "Un code promo ?"));

  const leftSubtitle =
    cur === "identity"
      ? (isGuest ? t("onboarding.joinWorkspaceSubtitle") : t("onboarding.createSpaceSubtitle"))
      : cur === "platforms"
        ? t("onboarding.platformsSubtitle")
        : cur === "volume"
          ? (en ? "All accounts combined, roughly. You can change it later." : "Tous comptes confondus, à peu près. Tu pourras le changer plus tard.")
        : cur === "source"
          ? t("onboarding.sourceSubtitle")
          : (cancelled
              ? (locale === "en"
                  ? "Payment cancelled. Add a promo code if you want, then resume payment."
                  : "Paiement annulé. Ajoute un code promo si tu veux, puis reprends le paiement.")
              : (locale === "en"
                  ? "Apply it now to get your discount at payment. Optional — you can skip it."
                  : "Applique-le maintenant pour ta réduction au paiement. Optionnel — tu peux passer."));

  return (
    <div className="lunera min-h-screen flex bg-canvas text-ink">
      {/* ── LEFT — Onboarding form ── */}
      {/* Pendant l'analyse, la colonne s'élargit (le panneau bleu sort à droite)
          et l'écran d'analyse se retrouve au centre. */}
      <div className={`flex-1 flex flex-col justify-between px-8 py-10 transition-[max-width] duration-700 ease-in-out ${cur === "analyze" ? "max-w-xl lg:max-w-[100vw]" : "max-w-xl"}`}>
        {/* Logo — mark + wordmark */}
        <div className="flex items-center gap-2.5">
          <Image src="/logo-mark.png" alt="DuupFlow" width={64} height={64} priority className="h-8 w-8 object-contain" />
          <Brand className="text-xl font-bold tracking-tight text-ink" />
        </div>

        {/* Form area */}
        <div className="w-full max-w-md mx-auto">
          {/* Step badge + indicator */}
          {!isGuest && cur !== "analyze" && (
            <div className="flex items-center gap-2 mb-5">
              <Badge variant="primary">
                {STEP_LABEL[cur]}
              </Badge>
              <span className="text-xs text-ink-muted">
                {t("onboarding.stepIndicator")
                  .replace("{n}", String(questionIndex + 1))
                  .replace("{total}", String(QUESTION_STEPS.length))}
              </span>
            </div>
          )}

          {cur !== "analyze" && (
            <div className="mb-8">
              <h1 className="text-2xl font-bold text-ink mb-1.5 tracking-tight">{leftTitle}</h1>
              <p className="text-ink-muted text-sm leading-relaxed">{leftSubtitle}</p>
            </div>
          )}

          {/* Écran d'analyse — récap animé, passe tout seul à la suite */}
          {cur === "analyze" && (
            <AnalyzeStep
              agencyName={agencyName.trim()}
              platforms={platforms}
              platformLabel={(id) => t(PLATFORMS.find((p) => p.id === id)?.key ?? "")}
              volumeLabel={VOLUME_TIERS[volume].label}
              locale={en ? "en" : "fr"}
              onDone={() => setStep((s) => s + 1)}
            />
          )}

          {/* Identity */}
          {cur === "identity" && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wide">
                  {t("onboarding.firstNameLabel")}
                </label>
                <Input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && validateAndNext()}
                  placeholder={t("onboarding.firstNamePlaceholder")}
                  autoFocus
                />
              </div>

              {!isGuest && (
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wide">
                    {t("onboarding.agencyLabel")}
                  </label>
                  <Input
                    type="text"
                    value={agencyName}
                    onChange={(e) => setAgencyName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && validateAndNext()}
                    placeholder={t("onboarding.agencyPlaceholder")}
                  />
                </div>
              )}
            </div>
          )}

          {/* Platforms — avec le logo de chaque réseau */}
          {cur === "platforms" && (
            <div className="grid grid-cols-2 gap-2.5 auto-rows-min">
              {PLATFORMS.map((p) => {
                const active = platforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePlatform(p.id)}
                    aria-pressed={active}
                    className={`rounded-control border px-3.5 py-2.5 text-sm font-medium text-left transition-all ${active ? "border-primary bg-primary/10 text-ink ring-4 ring-primary/10" : "border-line bg-subtle text-ink-muted hover:border-line-strong"}`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <PlatformLogo id={p.id} className="h-5 w-5 shrink-0" />
                        <span className="truncate">{t(p.key)}</span>
                      </span>
                      {active && (
                        <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Volume — curseur */}
          {cur === "volume" && (
            <div>
              <div className="rounded-card border border-line bg-subtle px-6 py-7 text-center">
                <p className="text-4xl font-bold tracking-tight text-ink">{VOLUME_TIERS[volume].label}</p>
                <p className="mt-1 text-sm text-ink-muted">{en ? "pieces of content / week" : "contenus / semaine"}</p>
              </div>
              <input
                type="range"
                min={0}
                max={VOLUME_TIERS.length - 1}
                step={1}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label={en ? "Pieces of content per week" : "Contenus par semaine"}
                aria-valuetext={`${VOLUME_TIERS[volume].label} ${en ? "per week" : "par semaine"}`}
                className="mt-6 w-full cursor-pointer accent-primary"
              />
              <div className="mt-2 flex justify-between text-xs text-ink-muted">
                <span>{VOLUME_TIERS[0].label}</span>
                <span>{VOLUME_TIERS[VOLUME_TIERS.length - 1].label}</span>
              </div>
            </div>
          )}

          {/* Source */}
          {cur === "source" && (
            <div className="grid grid-cols-2 gap-2 auto-rows-min">
              {SOURCES.map((s) => {
                const active = source === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSource(s.id)}
                    aria-pressed={active}
                    className={`rounded-control border px-3.5 py-2.5 text-sm font-medium text-left transition-all flex items-center justify-between ${active ? "border-primary bg-primary/10 text-ink ring-4 ring-primary/10" : "border-line bg-subtle text-ink-muted hover:border-line-strong"}`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <SourceIcon id={s.id} />
                      <span className="truncate">{t(s.key)}</span>
                    </span>
                    <span
                      className={`h-4 w-4 rounded-full border-[1.5px] flex items-center justify-center transition shrink-0 ${active ? "border-primary bg-primary" : "border-line-strong bg-transparent"}`}
                    >
                      {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Promo code (optionnel) */}
          {cur === "promo" && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5 uppercase tracking-wide">
                  {locale === "en" ? "Promo code" : "Code promo"}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={promo}
                    onChange={(e) => { setPromo(e.target.value); setPromoState("idle"); setPromoMsg(""); }}
                    onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), validatePromo())}
                    placeholder={locale === "en" ? "Enter a code (optional)" : "Entre un code (optionnel)"}
                    className="flex-1 uppercase"
                    autoFocus
                  />
                  <Button
                    variant="secondary"
                    onClick={validatePromo}
                    disabled={promoState === "validating" || !promo.trim()}
                    className="shrink-0"
                  >
                    {promoState === "validating" ? "…" : (locale === "en" ? "Apply" : "Appliquer")}
                  </Button>
                </div>
                {promoState === "valid" && <p className="mt-2 text-xs font-medium text-success">{promoMsg}</p>}
                {promoState === "invalid" && <p className="mt-2 text-xs font-medium text-danger">{promoMsg}</p>}
              </div>
              <p className="text-xs leading-relaxed text-ink-muted">
                {locale === "en"
                  ? "Have a partner or promo code? Add it here — the discount is applied automatically at payment. You can skip this step."
                  : "Un code partenaire ou promo ? Ajoute-le ici — la réduction est appliquée automatiquement au paiement. Tu peux passer cette étape."}
              </p>
            </div>
          )}

          {/* Error */}
          {error && (
            <p className="mt-4 text-xs text-danger bg-danger/10 border border-danger/25 rounded-field px-3 py-2">
              {error}
            </p>
          )}

          {/* Actions (masquées pendant l'écran d'analyse) */}
          {cur !== "analyze" && (
          <div className="mt-6 flex gap-3">
            {!isGuest && (
              <Button
                variant="secondary"
                onClick={() => {
                  setError("");
                  // Retour en chaîne : étape précédente ; depuis la 1re étape,
                  // on remonte à la page Tarifs (payant) ou à l'accueil (gratuit).
                  if (step === 0) router.push(paidSignup ? `${publicPath(locale, "/pricing")}#plans` : publicPath(locale, "/"));
                  // On saute l'écran d'analyse en revenant en arrière.
                  else setStep((s) => (STEPS[s - 1] === "analyze" ? s - 2 : s - 1));
                }}
                disabled={loading}
              >
                {t("onboarding.back")}
              </Button>
            )}
            <Button
              variant={cur === "promo" ? "special" : "primary"}
              onClick={validateAndNext}
              disabled={loading}
              className="flex-1"
            >
              {loading
                ? (cur === "promo"
                    ? (locale === "en" ? "Redirecting to payment…" : "Redirection vers le paiement…")
                    : t("onboarding.creating"))
                : cur === "promo"
                  ? (cancelled
                      ? (locale === "en" ? "Resume payment" : "Reprendre le paiement")
                      : (locale === "en" ? "Continue to payment" : "Continuer vers le paiement"))
                  : isLast
                    ? t("onboarding.finish")
                    : t("onboarding.continue")}
            </Button>
          </div>
          )}
        </div>

        {/* Footer — step dots progress (regular users only) */}
        <div className="flex items-center gap-1.5 h-4">
          {!isGuest && QUESTION_STEPS.map((id, i) => {
            const at = cur === "analyze" ? QUESTION_STEPS.indexOf("volume") + 0.5 : questionIndex;
            return (
              <span
                key={id}
                className={`h-1.5 rounded-full transition-all ${i === at ? "w-5 bg-primary" : i < at ? "w-1.5 bg-primary/50" : "w-1.5 bg-line-strong"}`}
              />
            );
          })}
        </div>
      </div>

      {/* ── RIGHT — Brand panel (shared with register) ── */}
      <AuthBrandPanel collapsed={cur === "analyze"} />
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense>
      <OnboardingForm />
    </Suspense>
  );
}
