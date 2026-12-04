// POST /api/ai-editor/generate
// Mode INTÉGRÉ de l'Éditeur IA : génère des variantes CÔTÉ SERVEUR (le user
// clique juste « Générer », aucune connexion). L'IA (Groq vision) compose les
// plans, le moteur de rendu les exécute.
//
// Garde-fou OBLIGATOIRE : c'est DuupFlow qui déclenche l'IA ici → chaque variante
// compte comme une « vidéo » dans le quota (réservé AVANT le rendu), sinon la
// génération n'a pas de frein.

import { requirePaidPlan } from "@/lib/plan-gate";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { reserveUsage, logUsageEvent, logAiEditorRender } from "@/lib/usage";
import { openJob } from "@/lib/job-journal";
import { directVariants } from "@/lib/ai-editor/director";
import { getLatestProject } from "@/lib/ai-editor/store";
import { editorScopeForUser } from "@/lib/ai-editor/scope";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  // Rangement des projets : le créateur actif (workspaces) ou le user — voir scope.ts.
  const { storeKey: sk } = await editorScopeForUser(user.id, req);
  // Plan gratuit : aucune variante (src/lib/free-plan.ts).
  const locked = await requirePaidPlan(user.id, "ai_editor");
  if (locked) return locked;

  let projectId: string | undefined;
  let count = 2;
  try {
    const body = (await req.json().catch(() => ({}))) as { projectId?: string; count?: number };
    projectId = body.projectId;
    if (Number.isFinite(Number(body.count))) count = Number(body.count);
  } catch { /* corps optionnel */ }

  // À défaut de projectId explicite, on prend le dernier projet du user.
  if (!projectId) {
    const latest = await getLatestProject(sk);
    if (!latest) return NextResponse.json({ error: "Aucun projet — analyse d'abord une référence." }, { status: 400 });
    projectId = latest.id;
  }

  count = Math.max(1, Math.min(3, Math.floor(count) || 2));

  // Garde-fou quota : chaque variante = une « vidéo ». Pro = illimité.
  // On RÉSERVE avant de générer (et pas « on contrôle puis on facture à la
  // fin ») : sinon deux générations lancées en même temps passent toutes les
  // deux le contrôle avec le même compteur. Le surplus est rendu juste après.
  const usage = await reserveUsage(user.id, "videos", count);
  if (!usage.allowed) {
    return NextResponse.json({ error: usage.message || "Quota atteint.", quota: true }, { status: 402 });
  }

  // Carnet des tâches : interruption par une mise à jour → quota rendu (lib/job-journal).
  const job = await openJob({ kind: "ai_editor_generate", userId: user.id, label: projectId, quota: { type: "videos", count, trialCredit: usage.trialCredit === true } });
  let res: Awaited<ReturnType<typeof directVariants>>;
  try {
    res = await directVariants(sk, projectId, count);
  } catch (err) {
    await job.settle("failed", 0, (err as Error)?.message);
    throw err;
  }
  if ("error" in res) {
    await job.settle("failed", 0, res.error);
    return NextResponse.json({ error: res.error }, { status: 422 });
  }

  // Ne facture QUE les variantes réellement rendues.
  await job.settle("done", res.variants.length);
  if (res.variants.length) {
    void logUsageEvent(user.id, "videos", res.variants.length, { storeKey: sk, origin: "ai_editor" });
    void logAiEditorRender(user.id, { storeKey: sk, qty: res.variants.length });
  }

  return NextResponse.json({ variants: res.variants, usedAI: res.usedAI });
}
