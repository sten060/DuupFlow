// GET  /api/fast-edit/templates?scope=mine|public&sort=most|least|recent&q=
//      ?scope=new&since=<ISO> → publics des AUTRES depuis cette date (cloche).
// POST /api/fast-edit/templates { name, overlay } → crée un template perso.
import { feT } from "@/lib/fast-edit/server-msg";
import { NextRequest, NextResponse } from "next/server";
import { fastEditGate } from "@/lib/fast-edit/access";
import { readJsonCapped, TEMPLATE_BODY_MAX } from "@/lib/fast-edit/body";
import { listMine, listPublic, listNewPublic, createTemplate, cleanName, cleanOverlay, type PublicSort } from "@/lib/fast-edit/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const user = g.user;
  const sp = req.nextUrl.searchParams;
  if (sp.get("scope") === "new") {
    const since = new Date(sp.get("since") ?? "");
    if (!Number.isFinite(since.getTime())) return NextResponse.json({ items: [] });
    return NextResponse.json(await listNewPublic(user.id, since.toISOString()));
  }
  if (sp.get("scope") === "public") {
    const s = sp.get("sort");
    const sort: PublicSort = s === "least" || s === "recent" ? s : "most";
    return NextResponse.json(await listPublic(user.id, sort, (sp.get("q") ?? "").slice(0, 60)));
  }
  return NextResponse.json(await listMine(user.id));
}

export async function POST(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const user = g.user;
  const raw = await readJsonCapped(req, TEMPLATE_BODY_MAX);
  if (raw === "too_big") return NextResponse.json({ error: await feT("Template trop lourd : retire une image ou allège-la."), code: "TOO_BIG" }, { status: 413 });
  const body = (raw ?? {}) as { name?: unknown; overlay?: unknown };
  const name = cleanName(body?.name);
  const overlay = cleanOverlay(body?.overlay);
  if (!name) return NextResponse.json({ error: await feT("Nom manquant."), code: "NAME" }, { status: 400 });
  if (!overlay) return NextResponse.json({ error: await feT("Template vide."), code: "EMPTY" }, { status: 400 });
  const r = await createTemplate(user.id, name, overlay);
  if ("error" in r) return NextResponse.json({ error: r.error, code: String(r.error).toUpperCase() }, { status: r.error === "limit" ? 409 : r.error === "unavailable" ? 503 : 500 });
  return NextResponse.json({ item: r.item });
}
