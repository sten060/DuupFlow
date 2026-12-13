// GET    /api/fast-edit/templates/:id — un template à soi, ou public (pour l'éditer / le dupliquer).
// PATCH  /api/fast-edit/templates/:id { name?, overlay?, isPublic? } — propriétaire seulement.
// DELETE /api/fast-edit/templates/:id
import { feT } from "@/lib/fast-edit/server-msg";
import { NextRequest, NextResponse } from "next/server";
import { fastEditGate } from "@/lib/fast-edit/access";
import { readJsonCapped, TEMPLATE_BODY_MAX } from "@/lib/fast-edit/body";
import { updateTemplate, deleteTemplate, cleanName, cleanOverlay, getUsableTemplate } from "@/lib/fast-edit/store";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const user = g.user;
  const item = await getUsableTemplate(user.id, params.id);
  return item ? NextResponse.json({ item }) : NextResponse.json({ error: await feT("notfound") }, { status: 404 });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const user = g.user;
  const raw = await readJsonCapped(req, TEMPLATE_BODY_MAX);
  if (raw === "too_big") return NextResponse.json({ error: await feT("Template trop lourd : retire une image ou allège-la."), code: "TOO_BIG" }, { status: 413 });
  const body = (raw ?? {}) as { name?: unknown; overlay?: unknown; isPublic?: unknown };
  const patch: { name?: string; overlay?: ReturnType<typeof cleanOverlay> & object; isPublic?: boolean } = {};
  if (body?.name !== undefined) { const n = cleanName(body.name); if (!n) return NextResponse.json({ error: await feT("Nom manquant."), code: "NAME" }, { status: 400 }); patch.name = n; }
  if (body?.overlay !== undefined) { const o = cleanOverlay(body.overlay); if (!o) return NextResponse.json({ error: await feT("Template vide."), code: "EMPTY" }, { status: 400 }); patch.overlay = o; }
  if (typeof body?.isPublic === "boolean") patch.isPublic = body.isPublic;
  const r = await updateTemplate(user.id, params.id, patch);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.error === "notfound" ? 404 : r.error === "unavailable" ? 503 : 500 });
  return NextResponse.json({ item: r.item });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const user = g.user;
  return (await deleteTemplate(user.id, params.id)) ? NextResponse.json({ ok: true }) : NextResponse.json({ error: await feT("db") }, { status: 500 });
}
