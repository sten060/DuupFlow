// POST /api/ai-editor/edit/caption  (JSON { caption, aspect? }) → image/png
// Rasterise UNE caption avec le MOTEUR DE RENDU (captionPng) : l'aperçu de
// l'éditeur manuel affiche exactement ce que l'export incrustera — pas une
// imitation navigateur. Le PNG couvre tout le cadre (position comprise) :
// le client le pose en calque plein cadre sur le lecteur.
//
// Coût : ~100 ms de sharp par rendu — mémorisé côté serveur (voir plus bas) ;
// on borne quand même la taille du JSON pour ne pas rasteriser n'importe quoi.

import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import os from "os";
import path from "path";
import crypto from "crypto";
import { createClient } from "@/lib/supabase/server";
import { captionPng } from "@/lib/ai-editor/render";
import type { EditCaption } from "@/lib/ai-editor/plan-types";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const CANVAS: Record<string, [number, number]> = { "9:16": [1080, 1920], "1:1": [1080, 1080], "16:9": [1920, 1080] };

/* Vérification du compte MÉMORISÉE 60 s par cookie de session : l'aperçu
   rafraîchit le texte à chaque geste (étirer, changer de police…) et l'aller-
   retour Supabase (~60 ms) en était la moitié du délai. Un cookie déjà vérifié
   par getUser() il y a moins d'une minute est réaccepté sans réseau ; un
   inconnu passe toujours par getUser() — jamais de rendu sans compte. */
const AUTH_TTL = 60_000;
const authCache: Map<string, number> = ((globalThis as unknown as { __duupCapAuth?: Map<string, number> }).__duupCapAuth ??= new Map());
async function authed(req: NextRequest): Promise<boolean> {
  const key = req.cookies.getAll().filter((c) => c.name.startsWith("sb-")).map((c) => `${c.name}=${c.value}`).sort().join(";");
  if (!key) return false;
  const until = authCache.get(key);
  if (until && until > Date.now()) return true;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!user) return false;
  if (authCache.size > 500) authCache.clear();
  authCache.set(key, Date.now() + AUTH_TTL);
  return true;
}

/* MÉMOIRE DES RENDUS : le rendu d'une caption est déterministe (même JSON →
   même PNG). Les cartes de templates Fast Edit redemandent les mêmes textes à
   chaque ouverture de page (des dizaines d'un coup) : sans mémoire, le serveur
   les redessinait tous, en concurrence avec les vidéos en cours. On garde les
   derniers PNG (borné en nombre ET en octets) et on fusionne les demandes
   identiques simultanées. Mémoire du process : un redéploiement repart à vide,
   donc jamais de vieux rendu après un correctif du moteur. */
const MAX_ITEMS = 600;
const MAX_BYTES = 80 * 1024 * 1024;
type CapMem = { done: Map<string, Buffer>; bytes: number; inflight: Map<string, Promise<Buffer>> };
const mem: CapMem = ((globalThis as unknown as { __duupCapMem?: CapMem }).__duupCapMem ??= { done: new Map(), bytes: 0, inflight: new Map() });
function remember(key: string, buf: Buffer) {
  const prev = mem.done.get(key);
  if (prev) { mem.done.delete(key); mem.bytes -= prev.length; }
  mem.done.set(key, buf);
  mem.bytes += buf.length;
  for (const [k, b] of mem.done) {
    if (mem.done.size <= MAX_ITEMS && mem.bytes <= MAX_BYTES) break;
    mem.done.delete(k);
    mem.bytes -= b.length;
  }
}
async function renderOnce(c: EditCaption, W: number, H: number): Promise<Buffer> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "duup_capprev_"));
  const out = path.join(dir, "caption.png");
  try {
    await captionPng(c, W, H, out);
    return await fs.readFile(out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
const png = (buf: Buffer) => new NextResponse(new Uint8Array(buf), {
  status: 200,
  headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300" },
});

export async function POST(req: NextRequest) {
  if (!(await authed(req))) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });

  const raw = await req.text().catch(() => "");
  if (raw.length > 20_000) return NextResponse.json({ error: "Caption trop volumineuse." }, { status: 413 });
  let body: { caption?: EditCaption; aspect?: string };
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON invalide." }, { status: 400 }); }
  const c = body.caption;
  if (!c || typeof c !== "object" || (typeof c.text !== "string" && !Array.isArray(c.spans))) {
    return NextResponse.json({ error: "Caption manquante." }, { status: 400 });
  }
  const [W, H] = CANVAS[body.aspect ?? "9:16"] ?? CANVAS["9:16"];

  const key = crypto.createHash("sha1").update(`${W}x${H}|${JSON.stringify(c)}`).digest("hex");
  const hit = mem.done.get(key);
  if (hit) {
    mem.done.delete(key); mem.done.set(key, hit); // le plus récent en dernier (LRU)
    return png(hit);
  }
  try {
    let job = mem.inflight.get(key);
    if (!job) {
      job = renderOnce(c, W, H);
      mem.inflight.set(key, job);
      job.then((b) => remember(key, b), () => {}).finally(() => mem.inflight.delete(key));
    }
    return png(await job);
  } catch (e) {
    console.error("[ai-editor/edit/caption] rasterisation échouée:", (e as Error)?.message);
    return NextResponse.json({ error: "Rendu de la caption impossible." }, { status: 422 });
  }
}
