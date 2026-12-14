// GET /api/ai-editor/variant/zip?projectId=…&ids=a,b,c
// Zippe plusieurs variantes du user connecté et renvoie l'archive en flux (download).
// Auth : ne sert QUE les fichiers du user (chemins construits depuis son id).

import { NextRequest, NextResponse } from "next/server";
import fsSync from "fs";
import path from "path";
import { Readable } from "stream";
import archiver from "archiver";
import { createClient } from "@/lib/supabase/server";
import { getProject, projectPaths } from "@/lib/ai-editor/store";
import { cleanFileName, neutralVideoName } from "@/lib/ai-editor/file-name";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { parseQuality, qualityStoredName } from "@/lib/fast-edit/export-quality";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  // Rangement des projets : le créateur actif (workspaces) ou le user — voir scope.ts.
  const { storeKey: sk } = await editorScopeForUser(user.id, req);

  const projectId = req.nextUrl.searchParams.get("projectId") || "";
  const ids = (req.nextUrl.searchParams.get("ids") || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!projectId || !ids.length) return NextResponse.json({ error: "Paramètres manquants." }, { status: 400 });

  const project = await getProject(sk, projectId);
  if (!project) return NextResponse.json({ error: "Projet introuvable." }, { status: 404 });

  const vd = projectPaths(sk, projectId).variantsDir;
  // Fast Edit : qualité choisie au téléchargement (voir /api/fast-edit/export).
  const q = project.origin === "fastedit" ? parseQuality(req.nextUrl.searchParams.get("q")) : 1080;
  const wanted = new Set(ids);
  // On garde l'ordre des variantes du projet, on filtre sur les ids demandés.
  const picked = project.variants.filter((v) => wanted.has(v.id));
  if (!picked.length) return NextResponse.json({ error: "Aucune variante valide." }, { status: 404 });

  const archive = archiver("zip", { zlib: { level: 0 } }); // mp4 déjà compressé → store (rapide)
  const used = new Set<string>();
  let added = 0;
  for (const v of picked) {
    const fp = path.join(vd, qualityStoredName(v.storedName, q));
    if (!fp.startsWith(vd)) continue; // garde path-traversal
    if (!fsSync.existsSync(fp)) continue; // fichier expiré/absent → on saute
    // Nom lisible (le même que la galerie — règle partagée) + unique dans l'archive.
    // Fast Edit : noms aléatoires façon téléphone (voir neutralVideoName).
    const neutral = project.origin === "fastedit";
    const base = neutral ? neutralVideoName(v.id, v.createdAt).replace(/\.mp4$/, "") : cleanFileName(v.label || "") || `variante-${project.variants.findIndex((x) => x.id === v.id) + 1}`;
    let name = `${base}.mp4`;
    let n = 2;
    while (used.has(name.toLowerCase())) name = `${base} (${n++}).mp4`;
    used.add(name.toLowerCase());
    archive.file(fp, { name });
    added++;
  }
  if (!added) return NextResponse.json({ error: "Fichiers introuvables (expirés ?)." }, { status: 404 });

  void archive.finalize(); // stream : ne pas await (le corps est consommé au fil de l'eau)

  // Jamais le nom du produit sur un fichier qui peut circuler (règle de la duplication).
  const filename = project.origin === "fastedit" ? `videos-${added}.zip` : `duupflow-variantes-${added}.zip`;
  return new Response(Readable.toWeb(archive) as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
