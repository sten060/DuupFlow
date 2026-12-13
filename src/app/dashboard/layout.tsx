import "@/app/globals.css";
import RootShell, { appMetadata } from "@/app/RootShell";
import { cookies } from "next/headers";
import { LanguageProvider } from "@/lib/i18n/context";
import Sidebar from "./sidebar";
import GlobalVideoProgress from "./videos/GlobalVideoProgress";
import ChatBot from "./components/ChatBot";
import NotificationBell from "./components/NotificationBell";
import FastEditTemplateWatcher from "./components/FastEditTemplateWatcher";
import TrialCreditsWatcher from "./components/TrialCreditsWatcher";
import InterruptedJobsWatcher from "./components/InterruptedJobsWatcher";
import PaymentOverdueModal from "./PaymentOverdueModal";
import SubscriptionCanceledModal from "./SubscriptionCanceledModal";
import ClaritySessionTags, {
  type ClarityPlan,
  type ClaritySegment,
} from "./ClaritySessionTags";
import { getServerLocale } from "@/lib/i18n/server";
import { OnboardingProvider } from "./onboarding/OnboardingProvider";
import { compteNouveau, compteAvantClaudeIntegre, ANNONCE_CLAUDE_INTEGRE, compteAvantAmelioration, compteAvantMajTextes, ANNONCE_MAJ_TEXTES, ANNONCE_AMELIORATION, ANNONCE_FAST_EDIT, compteAvantFastEdit } from "@/lib/launch";
import ClaudeBuiltinAnnounceModal from "./ClaudeBuiltinAnnounceModal";
import FeatureRequestAnnounce from "./components/FeatureRequestAnnounce";
import UpdateAnnounceModal from "./UpdateAnnounceModal";
import UpdateTour from "./onboarding/UpdateTour";
import AppOverview from "./onboarding/AppOverview";
import ModuleCoach from "./onboarding/ModuleCoach";
import GuidedPath from "./onboarding/GuidedPath";
import ModuleIntro from "./onboarding/ModuleIntro";
import TikTokReminder from "./TikTokReminder";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncStripeStateIfStale } from "@/lib/billing-sync";
import { effectivePlanForUser } from "@/lib/usage";
import { PlanGateProvider } from "./components/PlanGate";
import { isPaidPlan } from "@/lib/plans";
import { canUseFastEdit, fastEditPublic } from "@/lib/fast-edit/access";
import { hasProFeatures } from "@/lib/plans";
import FastEditAnnounceModal from "./FastEditAnnounceModal";

export const dynamic = "force-dynamic";
export const metadata = appMetadata;
export const revalidate = 0;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Fetch overdue status so we can mount the blocking modal globally —
  // it stays visible on every dashboard page until Stripe confirms payment.
  let overdue: { since: string | null; pausedPlan: string | null } | null = null;

  // One-shot "subscription canceled" popup — shown once after churn, then the
  // flag is consumed client-side. Read resiliently below (mig 050 may not be
  // applied yet).
  let cancellationPending = false;

  // Clarity session tags — set only when we have a usable user id + plan.
  // Computed server-side to avoid an extra client round-trip.
  let clarityTags:
    | { userId: string; plan: ClarityPlan; segment: ClaritySegment }
    | null = null;

  // Self-paced onboarding — the overview card (dashboard home) + a short
  // per-module coach on first open. Enabled for non-guest users; gated
  // per-area by profiles.onboarding_progress (mig 033). Mounted in the layout
  // so it persists across navigations.
  let onboarding: { enabled: boolean; progress: Record<string, boolean> } | null = null;

  // TikTok launch reminder — fires once, 12h after the pop-up was seen. Read
  // resiliently below (migration 034 may not be applied yet).
  let tiktok: { seenAt: string | null; reminderSent: boolean } | null = null;

  // Annonce « Claude intégré » — comptes d'avant le lancement, une seule fois.
  let annonceClaude = false;
  let annonceAmelioration = false;
  let annonceMaj = false;
  let annonceFastEdit = false;
  let fastEditUsable = false;
  let userId: string | null = null;

  // Paywall gate — a paid-plan signup that hasn't paid yet must finish Stripe
  // checkout before entering the app. Holds the plan to resume, else null.
  let gateToCheckout: string | null = null;

  // Plan EFFECTIF (invité → hôte, impayé → free) pour le verrou du plan gratuit
  // côté client (PlanGateProvider). Défaut « pro » sur erreur : le serveur
  // reste l'autorité (chaque route revérifie), on n'enferme personne à tort.
  let gatePlan = "pro";
  let gateIsGuest = false;
  // Fast Edit (en construction) : lien direct pour les comptes autorisés.
  let fastEditOpen = false;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      userId = user.id;
      // Self-heal: blocking call (kept fast by 6h cache in syncStripeStateIfStale)
      // so the modal shows on this very page-load if the user is overdue but
      // the webhook never fired (e.g. they were past_due before deploy).
      await syncStripeStateIfStale(user.id);

      const admin = createAdminClient();
      const { data: profile } = await admin
        .from("profiles")
        .select(
          "plan, has_paid, payment_overdue, payment_overdue_since, paused_plan, is_guest, stripe_customer_id",
        )
        .eq("id", user.id)
        .single();
      gatePlan = (await effectivePlanForUser(user.id)) ?? "free";
      gateIsGuest = profile?.is_guest === true;
      fastEditUsable = await canUseFastEdit(user).catch(() => false);
      // Lancé : le lien de la sidebar mène à la page pour TOUS (les plans sans
      // accès y voient l'écran « Réservé Pro & Agence »).
      fastEditOpen = fastEditPublic() || fastEditUsable;

      if (profile?.payment_overdue) {
        overdue = {
          since: (profile.payment_overdue_since as string | null) ?? null,
          pausedPlan: (profile.paused_plan as string | null) ?? null,
        };
      }

      // Cancellation notice — separate query so a missing column (mig 050 not
      // applied) can't break overdue / Clarity above. Defaults to not showing.
      try {
        const { data: cn } = await admin
          .from("profiles")
          .select("cancellation_notice_pending")
          .eq("id", user.id)
          .single();
        cancellationPending =
          (cn as { cancellation_notice_pending?: boolean } | null)
            ?.cancellation_notice_pending === true;
      } catch {
        cancellationPending = false;
      }

      // Onboarding state — separate query so a missing column (e.g. before
      // mig 033 is applied) can't break overdue / Clarity above. Default to
      // grandfathered (= nothing shows) on any miss.
      try {
        const { data: onb } = await admin
          .from("profiles")
          .select("onboarding_progress, created_at")
          .eq("id", user.id)
          .single();
        const onbProgress = (onb?.onboarding_progress as Record<string, boolean> | null) ?? {};
        annonceClaude =
          compteAvantClaudeIntegre((onb as { created_at?: string } | null)?.created_at) &&
          onbProgress[ANNONCE_CLAUDE_INTEGRE] !== true;
        annonceAmelioration =
          compteAvantAmelioration((onb as { created_at?: string } | null)?.created_at) &&
          onbProgress[ANNONCE_AMELIORATION] !== true;
        annonceMaj =
          compteAvantMajTextes((onb as { created_at?: string } | null)?.created_at) &&
          onbProgress[ANNONCE_MAJ_TEXTES] !== true;
        // Déjà passé par l'intro du module = déjà découvert : pas de popup en plus.
        annonceFastEdit =
          fastEditPublic() &&
          compteAvantFastEdit((onb as { created_at?: string } | null)?.created_at) &&
          onbProgress[ANNONCE_FAST_EDIT] !== true &&
          onbProgress["intro-fast-edit"] !== true;
        onboarding = {
          // ⚠️ Réservé aux comptes créés APRÈS la mise en service du nouveau
          // parcours. Les abonnés d'avant ont déjà découvert le produit à leur
          // façon : leur rejouer une visite guidée serait une régression pour
          // eux, pas une aide.
          enabled:
            profile != null &&
            profile.is_guest !== true &&
            compteNouveau((onb as { created_at?: string } | null)?.created_at),
          progress:
            (onb?.onboarding_progress as Record<string, boolean> | null) ?? {
              grandfathered: true,
            },
        };
      } catch {
        onboarding = null;
      }

      // TikTok 12h reminder state — separate query so a missing column (mig 034
      // not applied) can't break the layout; just yields no reminder.
      try {
        const { data: tk } = await admin
          .from("profiles")
          .select("tiktok_announce_seen_at, tiktok_reminder_sent_at")
          .eq("id", user.id)
          .single();
        if (tk) {
          tiktok = {
            seenAt: (tk as { tiktok_announce_seen_at: string | null }).tiktok_announce_seen_at ?? null,
            reminderSent:
              (tk as { tiktok_reminder_sent_at: string | null }).tiktok_reminder_sent_at != null,
          };
        }
      } catch {
        tiktok = null;
      }

      // Paywall gate — a user who picked a paid plan (pending_plan) but hasn't
      // paid (no has_paid, and never any Stripe customer → excludes churned
      // users who legitimately become free) must finish checkout first. Read in
      // a separate query so a missing pending_plan column (mig 048 not applied)
      // can't break the layout — it just means no gate.
      try {
        const { data: pp } = await admin
          .from("profiles")
          .select("pending_plan")
          .eq("id", user.id)
          .single();
        const pending = (pp as { pending_plan: string | null } | null)?.pending_plan ?? null;
        if (
          profile != null &&
          profile.is_guest !== true &&
          profile.has_paid !== true &&
          !profile.stripe_customer_id &&
          isPaidPlan(pending)
        ) {
          gateToCheckout = pending;
        }
      } catch {
        gateToCheckout = null;
      }

      // Compute Clarity segment.
      // Same definition as analytics views (mig. 025):
      //   payant  = has_paid AND NOT payment_overdue AND plan IN (solo,pro)
      //   active  = at least 1 row in usage_events with source='live'
      //   fantome = none of the above
      const rawPlan = (profile?.plan as string | null) ?? "free";
      const plan: ClarityPlan =
        isPaidPlan(rawPlan) ? rawPlan : "free";

      const isPaid =
        profile?.has_paid === true &&
        profile?.payment_overdue !== true &&
        isPaidPlan(rawPlan);

      let segment: ClaritySegment = "fantome";
      if (isPaid) {
        segment = "payant";
      } else {
        // EXISTS-style check — limit(1) means at most one row scanned thanks
        // to the partial index on usage_events(user_id, created_at) WHERE
        // source='live'. Cheap (<1 ms typical).
        const { data: liveRows } = await admin
          .from("usage_events")
          .select("id")
          .eq("user_id", user.id)
          .eq("source", "live")
          .limit(1);
        segment = (liveRows?.length ?? 0) > 0 ? "active" : "fantome";
      }

      clarityTags = { userId: user.id, plan, segment };
    }
  } catch {
    // Silently ignore — the modal just won't show. Never block the layout.
  }

  // Enforce the paywall outside the try so redirect()'s control-flow throw
  // isn't swallowed by the catch above.
  if (gateToCheckout) {
    // Reconnexion sans avoir payé → on renvoie sur l'étape "code promo / payer"
    // de l'onboarding (pas directement sur Stripe), où l'utilisateur reprend le
    // paiement (et peut (re)saisir un code promo).
    const loc = await getServerLocale();
    redirect(`/${loc}/onboarding?paywall=cancelled&plan=${gateToCheckout}`);
  }

  // Langue du dashboard connue côté serveur (cookie miroir de localStorage) :
  // le premier rendu est directement dans la bonne langue, sans flash anglais.
  const uiLang = (await cookies()).get("duupflow_ui_lang")?.value;
  const storageHint = uiLang === "fr" || uiLang === "en" ? uiLang : undefined;

  // Layout racine de l'app (voir src/app/RootShell.tsx).
  return (
    <RootShell lang="en">
    <LanguageProvider storageHint={storageHint}>
    <OnboardingProvider
      enabled={onboarding?.enabled ?? false}
      initialProgress={onboarding?.progress ?? { grandfathered: true }}
    >
    <PlanGateProvider plan={gatePlan} isGuest={gateIsGuest} overdue={overdue != null}>
    {/* Applique le thème (clair/sombre) avant le paint pour éviter le flash.
        Défaut = clair (nouveaux inscrits). */}
    <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.setAttribute('data-theme',localStorage.getItem('duupflow_theme')||'light')}catch(e){}try{document.documentElement.setAttribute('translate','no');document.documentElement.classList.add('notranslate')}catch(e){}" }} />
    {/* translate="no" : la traduction auto de Chrome (déclenchée par
        <html lang="en"> sur une page en français) réécrit les textes du DOM
        dans le dos de React → « removeChild… n'est pas un enfant » et écran
        d'erreur dès qu'un bloc change (parcours guidé, chat…). L'app est déjà
        en FR/EN : on ne la laisse pas traduire. */}
    <div
      translate="no"
      className="app-shell notranslate flex h-screen overflow-hidden bg-subtle text-ink"
    >
      {/* Sidebar — owns its own collapse state, brand & width animation */}
      <Sidebar fastEditOpen={fastEditOpen} />

      {/* Main content. overflow-x-hidden: a bare overflow-y-auto promotes the
          x-axis to "auto" too, which let the whole dashboard be dragged
          sideways on mobile — pin it so only vertical scrolling is possible. */}
      <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden relative pt-14 md:pt-0">
        {children}
      </div>

      {/* Persistent job progress overlay — survives page navigation */}
      <GlobalVideoProgress />
      <ChatBot />
      <NotificationBell />
      {/* Cloche : « nouveau template public » — seulement pour qui peut s'en servir. */}
      {userId && (fastEditUsable || (fastEditPublic() && hasProFeatures(gatePlan))) && <FastEditTemplateWatcher userId={userId} />}
      <TrialCreditsWatcher userId={clarityTags?.userId ?? null} />
      <InterruptedJobsWatcher userId={clarityTags?.userId ?? null} />
      {tiktok && <TikTokReminder seenAt={tiktok.seenAt} reminderSent={tiktok.reminderSent} />}

      {/* Annonce « Claude intégré » (Éditeur IA) — une fois par compte, à la
          connexion. Jamais par-dessus un modal BLOQUANT (overdue / churn), ni
          par-dessus la carte d'accueil de l'onboarding si elle est encore due. */}
      {/* Annonce de la mise à jour « Textes & Duplication IA » — PRIORITAIRE sur
          les autres annonces (elles passeront aux visites suivantes), mêmes
          garde-fous. */}
      {/* Parcours lancé par les boutons du pop-up (sessionStorage, rien en base). */}
      <UpdateTour />
      {annonceMaj && !cancellationPending && !overdue &&
        !(onboarding?.enabled && onboarding.progress.overview !== true && onboarding.progress.grandfathered !== true) && (
          <UpdateAnnounceModal />
        )}

      {/* Annonce du lancement de Fast Edit — passe après la mise à jour
          « Textes », avant les annonces plus anciennes. */}
      {annonceFastEdit && !annonceMaj && !cancellationPending && !overdue &&
        !(onboarding?.enabled && onboarding.progress.overview !== true && onboarding.progress.grandfathered !== true) && (
          <FastEditAnnounceModal canUse={fastEditUsable || hasProFeatures(gatePlan)} />
        )}

      {annonceClaude && !annonceMaj && !annonceFastEdit && !cancellationPending && !overdue &&
        !(onboarding?.enabled && onboarding.progress.overview !== true && onboarding.progress.grandfathered !== true) && (
          <ClaudeBuiltinAnnounceModal />
        )}

      {/* Annonce de la case « Amélioration » — même règles, et jamais en même
          temps que celle de Claude intégré (elle passera à la visite suivante). */}
      {annonceAmelioration && !annonceClaude && !annonceMaj && !annonceFastEdit && !cancellationPending && !overdue &&
        !(onboarding?.enabled && onboarding.progress.overview !== true && onboarding.progress.grandfathered !== true) && (
          <FeatureRequestAnnounce />
        )}

      {/* One-shot popup after a subscription cancellation → Free. Takes
          priority over the overdue modal (churn clears overdue, but guard
          anyway so we never stack two popups). */}
      {cancellationPending && <SubscriptionCanceledModal />}

      {/* Blocking modal shown while payment_overdue=true. Re-mounts on every
          page navigation so the user can't ignore it for long. */}
      {!cancellationPending && overdue && (
        <PaymentOverdueModal
          since={overdue.since}
          pausedPlan={overdue.pausedPlan}
        />
      )}

      {/* Microsoft Clarity — tag session with plan/segment/user_id (no PII). */}
      {clarityTags && (
        <ClaritySessionTags
          userId={clarityTags.userId}
          plan={clarityTags.plan}
          segment={clarityTags.segment}
        />
      )}

      {/* Self-paced onboarding — overview card (dashboard home) + per-module
          coach on first open. Mounted here so both persist across navigations. */}
      <AppOverview />
      <ModuleCoach />
      <GuidedPath />
            <ModuleIntro />
    </div>
    </PlanGateProvider>
    </OnboardingProvider>
    </LanguageProvider>
    </RootShell>
  );
}
