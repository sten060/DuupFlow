"use server";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordTransaction } from "@/lib/tokens-server";
import { centsToTokens } from "@/lib/tokens";
import { hasProFeatures } from "@/lib/plans";

/**
 * Areas of the self-paced onboarding. Each one is shown exactly once:
 *   • "overview"        — the app overview card on the dashboard home
 *   • module keys       — the short coach shown the first time a module opens
 *
 * Whitelisted so a stray client call can never write arbitrary JSON keys.
 */
const ONBOARDING_AREAS = [
  "overview",
  // Intros de module (ModuleIntro) : la fenêtre d'explication vue une seule fois.
  "intro-videos",
  "intro-images",
  "intro-ai-editor",
  "intro-fast-edit",
  "images",
  "videos",
  "videos-simple",
  "videos-advanced",
  "similarity",
  "generate",
  "ai-detection",
  // Visites de sous-pages (EXTRA_COACHES) : sans leur clé ici, « vue » ne
  // s'enregistrait pas et la visite pouvait revenir.
  "videos-ai",
  "workspaces",
  "import",
  // Annonce « Claude intégré » (ClaudeBuiltinAnnounceModal) — vue une fois.
  "announce-claude-builtin",
  // Annonce de la case « Amélioration » (FeatureRequestAnnounce) — vue une fois.
  "announce-feature-requests",
  // Annonce de la mise à jour « Textes & Duplication IA » (UpdateAnnounceModal).
  "announce-update-textes",
  // Annonce du lancement de Fast Edit (FastEditAnnounceModal).
  "announce-fast-edit",
] as const;

/**
 * Mark one onboarding area as seen so it never auto-shows again.
 *
 * Merges the single key into profiles.onboarding_progress (read-modify-write
 * so other keys are preserved). Best-effort and idempotent — a failed write
 * just means the area may show once more; the UI never blocks on it.
 */
export async function markOnboardingSeen(area: string): Promise<void> {
  if (!ONBOARDING_AREAS.includes(area as (typeof ONBOARDING_AREAS)[number])) return;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("profiles")
    .select("onboarding_progress")
    .eq("id", user.id)
    .single();

  const current =
    (row?.onboarding_progress as Record<string, boolean> | null) ?? {};
  if (current[area] === true) return; // already seen — skip the write

  await admin
    .from("profiles")
    .update({ onboarding_progress: { ...current, [area]: true } })
    .eq("id", user.id);
}

/**
 * Ré-arme des surfaces d'onboarding (les remet à « jamais vues »).
 *
 * Les fenêtres d'intro de module ne s'affichent qu'UNE fois dans la vie d'un
 * compte : sans ça, « Revoir la visite » rejouait la carte d'accueil mais plus
 * rien derrière — le user relançait un parcours dont toutes les explications
 * étaient déjà consommées. Même liste blanche que markOnboardingSeen.
 */
export async function resetOnboardingAreas(areas: string[]): Promise<void> {
  const cibles = areas.filter((a) =>
    ONBOARDING_AREAS.includes(a as (typeof ONBOARDING_AREAS)[number]),
  );
  if (cibles.length === 0) return;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;

  const admin = createAdminClient();
  const { data: row } = await admin
    .from("profiles")
    .select("onboarding_progress")
    .eq("id", user.id)
    .single();

  const current = { ...((row?.onboarding_progress as Record<string, boolean> | null) ?? {}) };
  for (const a of cibles) delete current[a];

  await admin.from("profiles").update({ onboarding_progress: current }).eq("id", user.id);
}

/**
 * Acknowledge the one-shot AI Variation launch announcement.
 *
 * Triggers exactly once per existing user (`variation_ia_announced_at IS NULL`)
 * — credits launch-bonus tokens then marks the column to prevent re-show.
 *
 * Bonus per plan:
 *   • Solo  → 3 tokens
 *   • Pro / legacy → 5 tokens
 *   • Free  → 0 (Free is a new-tier; existing users were Solo/Pro at launch)
 */
export async function acknowledgeVariationAnnouncement(): Promise<{
  credited: boolean;
  bonusTokens: number;
}> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { credited: false, bonusTokens: 0 };

  const admin = createAdminClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("plan, has_paid, variation_ia_announced_at")
    .eq("id", user.id)
    .single();

  // Already acknowledged → no-op (idempotent against double-clicks / race).
  if (!profile || profile.variation_ia_announced_at != null) {
    return { credited: false, bonusTokens: 0 };
  }

  // Resolve effective plan (legacy users with has_paid + null plan = pro).
  const effectivePlan = profile.plan ?? (profile.has_paid ? "pro" : "free");
  // ⚠️ Montant exprimé en CENTIMES, jamais calculé depuis la valeur du token.
  // L'ancien calcul dépendait de la valeur du token : le jour où 1 token est
  // passé de 40 c à 1 c, le bonus aurait été divisé par 40 sans que personne
  // ne le voie. La valeur réelle offerte est ici figée (1,20 € / 2 €).
  const bonusCents = effectivePlan === "free" ? 0 : hasProFeatures(effectivePlan) ? 200 : 120;
  const bonusTokens = centsToTokens(bonusCents);

  if (bonusCents > 0) {
    await recordTransaction({
      userId: user.id,
      deltaCents: bonusCents,
      reason: "variation_ia_launch",
      metadata: { plan: effectivePlan, tokens: bonusTokens },
    });
  }

  await admin
    .from("profiles")
    .update({ variation_ia_announced_at: new Date().toISOString() })
    .eq("id", user.id);

  return { credited: bonusCents > 0, bonusTokens };
}

/**
 * Acknowledge the one-shot TikTok launch announcement pop-up.
 *
 * Sets `tiktok_announce_seen_at = NOW()` so the pop-up never re-opens (per user,
 * DB-backed, cross-device). Best-effort: if the column doesn't exist yet
 * (migration 034 not applied), the write simply no-ops — the client also keeps a
 * localStorage guard so the pop-up still won't loop in that case.
 */
export async function acknowledgeTikTokAnnouncement(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const admin = createAdminClient();
  try {
    await admin
      .from("profiles")
      .update({ tiktok_announce_seen_at: new Date().toISOString() })
      .eq("id", user.id);
  } catch { /* column missing (pre-migration) — localStorage guard covers it */ }
}

/**
 * Mark the 12h TikTok reminder notification as sent — once per user, DB-backed.
 * Best-effort / resilient like acknowledgeTikTokAnnouncement.
 */
export async function markTikTokReminderSent(): Promise<void> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  const admin = createAdminClient();
  try {
    await admin
      .from("profiles")
      .update({ tiktok_reminder_sent_at: new Date().toISOString() })
      .eq("id", user.id);
  } catch { /* column missing (pre-migration) */ }
}
