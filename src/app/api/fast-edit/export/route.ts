// Préparation d'un téléchargement Fast Edit dans une autre qualité (720p / 4K).
//   POST { projectId, ids: [variantId…], quality } → { id, total }  (tâche de fond)
//   GET  ?id=…                                     → { status, done, total, error }
// Une fois « done », les routes /api/ai-editor/variant(?q=) et /zip(?q=) servent
// les fichiers convertis. 1080p = la sortie normale : rien à préparer.
// Pas de quota : c'est la MÊME vidéo, dans une autre taille.
import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { fastEditGate } from "@/lib/fast-edit/access";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { getProject, projectPaths } from "@/lib/ai-editor/store";
import { exportVideoAt } from "@/lib/ai-editor/render";
import { parseQuality, qualityStoredName } from "@/lib/fast-edit/export-quality";
import { feT, feLang, feMsg } from "@/lib/fast-edit/server-msg";
import { FAST_EDIT_LIMITS } from "@/lib/fast-edit/templates";

export const dynamic = "force-dynamic";

/** Tout un lancement doit pouvoir se télécharger d'un coup (même plafond). */
const MAX_IDS = FAST_EDIT_LIMITS.rendersPerLaunch;
type Job = { id: string; storeKey: string; status: "running" | "done" | "failed"; done: number; total: number; error: string | null; at: number };
const G = globalThis as unknown as { __feExports?: Map<string, Job> };
const JOBS = (G.__feExports ??= new Map<string, Job>());
const TTL = 2 * 3600_000;

export async function POST(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const { storeKey } = await editorScopeForUser(g.user!.id, req);
  for (const [k, j] of JOBS) if (Date.now() - j.at > TTL) JOBS.delete(k);
  const body = (await req.json().catch(() => null)) as { projectId?: unknown; ids?: unknown; quality?: unknown } | null;
  const quality = parseQuality(body?.quality);
  const ids = Array.isArray(body?.ids) ? body!.ids.filter((x): x is string => typeof x === "string").slice(0, MAX_IDS) : [];
  const project = typeof body?.projectId === "string" ? await getProject(storeKey, body.projectId) : null;
  if (!project || project.origin !== "fastedit") return NextResponse.json({ error: await feT("Série introuvable : relance les montages.") }, { status: 404 });
  const variants = project.variants.filter((v) => ids.includes(v.id));
  if (!variants.length) return NextResponse.json({ error: await feT("Aucune vidéo à télécharger.") }, { status: 400 });
  // Une conversion à la fois par compte : la 4K est lourde pour le serveur partagé.
  if ([...JOBS.values()].some((j) => j.storeKey === storeKey && j.status === "running")) {
    return NextResponse.json({ error: await feT("Une conversion est déjà en cours : attends qu'elle se termine.") }, { status: 429 });
  }
  const job: Job = { id: crypto.randomBytes(9).toString("hex"), storeKey, status: "running", done: 0, total: variants.length, error: null, at: Date.now() };
  JOBS.set(job.id, job);
  const dir = projectPaths(storeKey, project.id).variantsDir;
  void (async () => {
    try {
      for (const v of variants) {
        const src = path.join(dir, v.storedName);
        const dest = path.join(dir, qualityStoredName(v.storedName, quality));
        const ready = quality === 1080 || await fs.stat(dest).then((st) => st.size > 0, () => false);
        if (!ready) {
          if (!(await fs.stat(src).then(() => true, () => false))) throw new Error("Une vidéo a expiré (gardée 2 h après la fin de la série) : relance la série.");
          const err = await exportVideoAt(src, dest, quality);
          if (err) { console.error("[fast-edit/export]", err); throw new Error("La conversion a échoué : réessaie."); }
        }
        job.done++;
      }
      job.status = "done";
    } catch (e) {
      job.status = "failed";
      job.error = (e as Error).message;
    }
  })();
  return NextResponse.json({ id: job.id, total: job.total });
}

export async function GET(req: NextRequest) {
  const g = await fastEditGate();
  if (g.error) return g.error;
  const { storeKey } = await editorScopeForUser(g.user!.id, req);
  const j = JOBS.get(req.nextUrl.searchParams.get("id") ?? "");
  if (!j || j.storeKey !== storeKey) return NextResponse.json({ status: "unknown" });
  const lang = await feLang();
  return NextResponse.json({ status: j.status, done: j.done, total: j.total, error: j.error ? feMsg(lang, j.error) : null });
}
