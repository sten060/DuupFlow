// Envoi d'un rush Fast Edit PAR MORCEAUX de 8 Mo (jamais la vidéo entière en
// mémoire serveur).
//
//   POST /api/fast-edit/upload?name=<fichier>&size=<octets>  → { uploadId, chunk }
//        ouvre l'envoi (fichier vide sur disque)
//   PUT  /api/fast-edit/upload?id=<uploadId>&offset=<octets>  (corps = morceau)
//        → { received }   ajoute le morceau À LA SUITE (offset = taille actuelle)
//
// Pourquoi des morceaux ? Mesuré le 12/12/2026 : un envoi d'un seul bloc vers
// une route app/api montait la mémoire du serveur de ~900 Mo pour 600 Mo
// envoyés (le corps n'est pas freiné à la lecture). 20 rushes lourds
// auraient fait tomber le serveur pour tous les clients. En morceaux, la
// mémoire est bornée à ~8 Mo par envoi en cours, quel que soit le poids total.
import { NextRequest, NextResponse } from "next/server";
import fsp from "fs/promises";
import { fastEditGate } from "@/lib/fast-edit/access";
import { fastEditPlanError } from "@/lib/fast-edit/quota";
import { editorScopeForUser } from "@/lib/ai-editor/scope";
import { newUpload, uploadDir, uploadPath, pendingUploads, pendingBytes, diskHasRoomFor, MAX_UPLOAD_BYTES, MAX_PENDING_UPLOADS, MAX_PENDING_BYTES, UPLOAD_CHUNK_BYTES } from "@/lib/fast-edit/uploads";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function who(req: NextRequest): Promise<{ error: NextResponse; storeKey?: undefined } | { storeKey: string; error?: undefined }> {
  const g = await fastEditGate();
  if (g.error) return { error: g.error };
  const planErr = await fastEditPlanError(g.user.id);
  if (planErr) return { error: planErr };
  const { storeKey } = await editorScopeForUser(g.user.id, req);
  return { storeKey };
}

export async function POST(req: NextRequest) {
  const w = await who(req);
  if (w.error) return w.error;
  const sp = req.nextUrl.searchParams;
  const name = (sp.get("name") ?? "video.mp4").slice(0, 200);
  const size = Number(sp.get("size") ?? 0);
  if (!/\.(mp4|mov|webm|m4v)$/i.test(name)) return NextResponse.json({ error: "Format non pris en charge (MP4, MOV, WEBM)." }, { status: 415 });
  if (!(size > 0)) return NextResponse.json({ error: "Vidéo vide." }, { status: 400 });
  if (size > MAX_UPLOAD_BYTES) return NextResponse.json({ error: "Vidéo trop lourde (2 Go max) : compresse-la (Compresseur) puis réessaie." }, { status: 413 });
  if ((await pendingUploads(w.storeKey)) >= MAX_PENDING_UPLOADS) {
    return NextResponse.json({ error: "Trop de vidéos en attente : lance (ou recharge) ta série avant d'en envoyer d'autres." }, { status: 429 });
  }
  if ((await pendingBytes(w.storeKey)) + size > MAX_PENDING_BYTES) {
    return NextResponse.json({ error: "Trop de vidéos lourdes en attente (8 Go max) : lance ta série avant d'en envoyer d'autres." }, { status: 429 });
  }
  await fsp.mkdir(uploadDir(), { recursive: true });
  if (!(await diskHasRoomFor(size))) {
    console.warn(`[fast-edit/upload] disque presque plein : envoi de ${Math.round(size / 1e6)} Mo refusé`);
    return NextResponse.json({ error: "Le serveur est très chargé en ce moment : réessaie dans quelques minutes." }, { status: 507 });
  }
  const up = newUpload(w.storeKey, name);
  if (!up) return NextResponse.json({ error: "Nom de fichier invalide." }, { status: 400 });
  await fsp.mkdir(uploadDir(), { recursive: true });
  await fsp.writeFile(up.abs, "");
  return NextResponse.json({ uploadId: up.id, chunk: UPLOAD_CHUNK_BYTES });
}

export async function PUT(req: NextRequest) {
  const w = await who(req);
  if (w.error) return w.error;
  const sp = req.nextUrl.searchParams;
  const abs = uploadPath(w.storeKey, sp.get("id"));
  if (!abs) return NextResponse.json({ error: "Envoi inconnu : recommence." }, { status: 404 });
  const offset = Number(sp.get("offset"));
  // Morceau annoncé trop gros → refusé AVANT d'être lu.
  if (Number(req.headers.get("content-length") ?? 0) > UPLOAD_CHUNK_BYTES) return NextResponse.json({ error: "Morceau trop gros." }, { status: 413 });
  let cur: number;
  try { cur = (await fsp.stat(abs)).size; } catch { return NextResponse.json({ error: "Envoi inconnu : recommence." }, { status: 404 }); }
  // Morceaux strictement à la suite (un renvoi du même morceau est ignoré).
  if (offset !== cur) return NextResponse.json({ error: "Morceau hors séquence.", received: cur }, { status: 409 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > UPLOAD_CHUNK_BYTES) return NextResponse.json({ error: "Morceau trop gros." }, { status: 413 });
  if (cur + buf.length > MAX_UPLOAD_BYTES) {
    await fsp.rm(abs, { force: true }).catch(() => {});
    return NextResponse.json({ error: "Vidéo trop lourde (2 Go max)." }, { status: 413 });
  }
  await fsp.appendFile(abs, buf);
  return NextResponse.json({ received: cur + buf.length });
}
