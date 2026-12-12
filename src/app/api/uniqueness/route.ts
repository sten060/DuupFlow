// POST /api/uniqueness — scores d'unicité des copies affichées dans le dashboard.
// Body : { items: [{ key, name }] }  (key = dossier de /api/out/<key>/<name>)
// Réponse : { scores: { "<key>/<name>": UniquenessPublic } }
// Accès : uniquement les dossiers que l'utilisateur peut lire (même règle que /api/out).

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { canReadOutKey } from "@/app/dashboard/utils";
import { getScores, type UniquenessPublic } from "@/lib/uniqueness/store";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });

  let items: { key?: unknown; name?: unknown }[] = [];
  try {
    const body = await req.json();
    items = Array.isArray(body?.items) ? body.items.slice(0, 500) : [];
  } catch {
    return NextResponse.json({ error: "Body JSON invalide" }, { status: 400 });
  }

  const byKey = new Map<string, string[]>();
  for (const it of items) {
    if (typeof it.key !== "string" || typeof it.name !== "string") continue;
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(it.key) || it.name.includes("/") || it.name.includes("..")) continue;
    byKey.set(it.key, [...(byKey.get(it.key) ?? []), it.name]);
  }

  const scores: Record<string, UniquenessPublic> = {};
  for (const [key, names] of byKey) {
    if (!(await canReadOutKey(user.id, key))) continue;
    const found = await getScores(key, names);
    for (const [name, s] of Object.entries(found)) scores[`${key}/${name}`] = s;
  }
  return NextResponse.json({ scores });
}
