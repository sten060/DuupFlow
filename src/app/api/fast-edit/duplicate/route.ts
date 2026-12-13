// Fast Edit → Duplication : chaque montage FINI devient N copies uniques
// (compteur « Variantes »), avec le même moteur que la page Duplication.
//
//   POST { projectId, variantIds: [...], count }  → { id }   (tâche de fond)
//   GET  ?id=dup_…                                  → avancement + liens des copies
//
// Réglages = niveau « Conseillé » de la Duplication (sans filigrane : il faut
// un logo réglé par l'utilisateur). Quota : 1 copie = 1 vidéo, réservé avant de
// produire, le non-livré est rendu (même règle que partout). Les copies vont
// dans le dossier du créateur : elles apparaissent aussi dans la Duplication.
import { feT } from "@/lib/fast-edit/server-msg";
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import { fastEditGate } from "@/lib/fast-edit/access";
import { fastEditPlanError } from "@/lib/fast-edit/quota";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { getProject, projectPaths } from "@/lib/ai-editor/store";
import { startVideoDuplication, getDupJob, dupJobsFor } from "@/lib/ai-editor/mcp-duplicate";
import { FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";

export const dynamic = "force-dynamic";

const PACKS = ["metadata", "metadata_technical", "audio", "audio_volume", "audio_pitch", "pixel_magic", "motion", "visual"];
const MAX_SOURCES = 60;

async function gate(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return { error: g.error };
  const planErr = await fastEditPlanError(g.user.id);
  if (planErr) return { error: planErr };
  const { storeKey } = await editorScopeForUser(g.user.id, req);
  return { user: g.user, storeKey };
}

/** Nom lisible et sûr pour un fichier (« Karaoké viral · rush » → « Karaoke-viral-rush »). */
function safeName(label: string | undefined, i: number): string {
  const base = (label ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${base || "montage"}-${i + 1}.mp4`;
}

export async function POST(req: NextRequest) {
  const g = await gate(req);
  if (g.error) return g.error;
  const { user, storeKey } = g;
  const body = (await req.json().catch(() => null)) as { projectId?: unknown; variantIds?: unknown; count?: unknown } | null;
  const projectId = typeof body?.projectId === "string" ? body.projectId : "";
  const ids = Array.isArray(body?.variantIds) ? body.variantIds.filter((x): x is string => typeof x === "string") : [];
  const count = Math.floor(Number(body?.count));
  if (!ids.length || ids.length > MAX_SOURCES) return NextResponse.json({ error: await feT("Aucun montage à dupliquer.") }, { status: 400 });
  if (!(count >= FAST_EDIT_LIMITS.variants.min && count <= FAST_EDIT_LIMITS.variants.max)) {
    return NextResponse.json({ error: await feT("Nombre de variantes invalide.") }, { status: 400 });
  }
  if (dupJobsFor(storeKey).some((j) => j.status === "running")) {
    return NextResponse.json({ error: await feT("Une duplication est déjà en cours : attends qu'elle se termine.") }, { status: 429 });
  }
  const project = await getProject(storeKey, projectId);
  if (!project || project.origin !== "fastedit") return NextResponse.json({ error: await feT("Série introuvable : relance les montages.") }, { status: 404 });

  // Copie des montages dans un dossier de travail : un montage peut expirer
  // (1 h) pendant la duplication, la copie, elle, reste jusqu'à la fin.
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "duup_fedup_"));
  const given: { name: string; tmpPath: string }[] = [];
  try {
    const { variantsDir } = projectPaths(storeKey, project.id);
    for (const [i, id] of ids.entries()) {
      const v = project.variants.find((x) => x.id === id);
      if (!v) throw new Error("Un montage a expiré (gardé 1 h) : relance la série.");
      const name = safeName(v.label, i);
      const dest = path.join(tmp, name);
      await fs.copyFile(path.join(variantsDir, v.storedName), dest).catch(() => { throw new Error("Un montage a expiré (gardé 1 h) : relance la série."); });
      given.push({ name, tmpPath: dest });
    }
  } catch (e) {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    return NextResponse.json({ error: (e as Error).message }, { status: 410 });
  }

  const res = await startVideoDuplication(user.id, storeKey, { mode: "simple", count, packs: PACKS, intensity: "balanced" }, given);
  if (!res.job) {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
    // Quota atteint / plan : même message que le reste de l'app.
    return NextResponse.json({ error: (res.error ?? "Duplication impossible.").replace(/ Explique au user.*$| Propose au user.*$/, "") }, { status: 402 });
  }
  return NextResponse.json({ id: res.job.id, requested: res.job.requested });
}

export async function GET(req: NextRequest) {
  const g = await gate(req);
  if (g.error) return g.error;
  const job = getDupJob(req.nextUrl.searchParams.get("id") ?? "");
  if (!job || job.storeKey !== g.storeKey) return NextResponse.json({ status: "unknown" });
  const base = `/api/out/${encodeURIComponent(g.storeKey)}/`;
  return NextResponse.json({
    status: job.status, progress: job.progress, requested: job.requested,
    message: job.status === "failed" ? job.message : null,
    files: job.outputs.map((n) => ({ name: n, url: base + encodeURIComponent(n) })),
  });
}
