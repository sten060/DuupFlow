// Avis d'interruption des tâches longues (carnet server_jobs, lib/job-journal).
//
// GET  → les tâches de l'utilisateur connecté coupées par une mise à jour du
//        serveur et pas encore vues (au plus 20, 7 derniers jours).
// POST { ids: string[] } → marquées « vues » (l'avis ne revient plus).
//
// Table absente (migration 063 pas appliquée) → liste vide, sans erreur.

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return NextResponse.json({ jobs: [] });
  const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const { data, error } = await createAdminClient()
    .from("server_jobs")
    .select("id, kind, label, quota_type, reserved, delivered, refunded, created_at")
    .eq("user_id", user.id)
    .eq("status", "interrupted")
    .eq("notified", false)
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) return NextResponse.json({ jobs: [] });
  return NextResponse.json({ jobs: data ?? [] });
}

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, 50) : [];
  if (!ids.length) return NextResponse.json({ ok: true });
  await createAdminClient().from("server_jobs").update({ notified: true }).eq("user_id", user.id).in("id", ids);
  return NextResponse.json({ ok: true });
}
