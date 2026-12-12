// Fiches de variantes d'un template (aperçus de l'étape « Variantes »).
//   GET  ?templateId=&base=1          → fiches enregistrées (AUCUN appel IA)
//   POST { templateId, base, count }  → « Nouvelles variantes » : UN appel IA
//        (count − 1 fiches : la variante n°1 est le template tel quel),
//        enregistrées avec le template pour les prochains lancements.
import { NextRequest, NextResponse } from "next/server";
import { fastEditGate } from "@/lib/fast-edit/access";
import { fastEditPlanError } from "@/lib/fast-edit/quota";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { FAST_EDIT_TEMPLATES } from "@/lib/fast-edit/templates";
import { getUsableTemplate } from "@/lib/fast-edit/store";
import { loadVariants, resolveSheets } from "@/lib/fast-edit/variant-store";
import { MAX_VARIANTS } from "@/lib/fast-edit/variants";
import type { TemplateDoc } from "@/lib/fast-edit/template-doc";

export const dynamic = "force-dynamic";

async function docOf(userId: string, templateId: string, base: boolean): Promise<TemplateDoc | null> {
  if (base) return FAST_EDIT_TEMPLATES.find((x) => x.id === templateId)?.doc ?? null;
  return (await getUsableTemplate(userId, templateId))?.overlay ?? null;
}

export async function GET(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const sp = req.nextUrl.searchParams;
  const templateId = (sp.get("templateId") ?? "").slice(0, 80);
  const doc = await docOf(g.user.id, templateId, sp.get("base") === "1");
  if (!doc) return NextResponse.json({ error: "Template introuvable." }, { status: 404 });
  const { storeKey } = await editorScopeForUser(g.user.id, req);
  const saved = await loadVariants(g.user.id, storeKey, templateId, doc);
  return NextResponse.json({ sheets: saved?.by === "ai" ? saved.sheets : [], at: saved?.at ?? null });
}

export async function POST(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  // Un appel IA = de la production : plan gratuit refusé (comme le lancement).
  const planErr = await fastEditPlanError(g.user.id);
  if (planErr) return planErr;
  const b = (await req.json().catch(() => null)) as { templateId?: unknown; base?: unknown; count?: unknown } | null;
  const templateId = typeof b?.templateId === "string" ? b.templateId.slice(0, 80) : "";
  const count = Math.floor(Number(b?.count));
  if (!(count >= 2 && count <= MAX_VARIANTS)) return NextResponse.json({ error: "Choisis entre 2 et 10 variantes." }, { status: 400 });
  const doc = await docOf(g.user.id, templateId, b?.base === true);
  if (!doc) return NextResponse.json({ error: "Template introuvable." }, { status: 404 });
  const { storeKey } = await editorScopeForUser(g.user.id, req);
  const r = await resolveSheets({ userId: g.user.id, storeKey, templateId, doc, count, fresh: true });
  return NextResponse.json({ sheets: r.sheets, by: r.by, usage: r.usage, ...(r.error ? { note: "L'IA n'a pas répondu : variantes tirées au hasard dans les mêmes règles." } : {}) });
}
