// Fast Edit — rushes envoyés UN PAR UN, par morceaux de 8 Mo ajoutés sur
// disque (jamais la vidéo entière en mémoire). Le lancement du montage ne reçoit ensuite que
// leurs identifiants.
//
// Dossier : <OUT_BASE>/.fe-up (volume persistant en prod) ; un fichier non
// utilisé est balayé au bout de 6 h par cleanupOldFiles (règle des dossiers
// « . »). Chaque nom de fichier commence par la clé du compte : un identifiant
// envoyé par un autre compte ne peut jamais pointer sur ce fichier.
import os from "os";
import path from "path";
import crypto from "crypto";
import fs from "fs/promises";
import { FAST_EDIT_LIMITS } from "./templates";

/** Poids max d'un rush : ~5 min de 4K iPhone. La mémoire serveur n'en dépend
 *  pas (envoi par morceaux) ; ce qui compte, c'est la place sur le disque. */
export const MAX_UPLOAD_BYTES = FAST_EDIT_LIMITS.uploadBytes;
/** Poids total max des rushes en attente d'un compte. */
export const MAX_PENDING_BYTES = 8 * 1024 ** 3;
/** Place à laisser libre sur le disque (rendus, duplications des autres). */
const DISK_MARGIN_BYTES = 3 * 1024 ** 3;
/** Taille d'un morceau d'envoi : borne la mémoire serveur par envoi en cours. */
export const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;
/** Rushes en attente max par compte (envoyés mais pas encore montés). */
export const MAX_PENDING_UPLOADS = 40;
/** Identifiant d'envoi = 32 hexa + TAILLE ANNONCÉE + extension. La taille
 *  annoncée est gravée dans le nom : le serveur ne peut jamais recevoir plus
 *  que ce qui a été réservé (limite d'attente par compte non contournable). */
const ID_RE = /^[a-f0-9]{32}-(\d{1,11})\.(mp4|mov|webm|m4v|mp3|m4a|wav|aac)$/;

/** Taille annoncée à l'ouverture de l'envoi (gravée dans son identifiant). */
export function declaredSize(id: string): number {
  const m = path.basename(id).match(/[a-f0-9]{32}-(\d{1,11})\.[a-z0-9]+$/);
  return m ? Number(m[1]) : 0;
}

export function uploadDir(): string {
  return path.join(process.env.OUT_BASE ?? path.join(os.tmpdir(), "duupflow"), ".fe-up");
}
const keyPrefix = (storeKey: string) => crypto.createHash("sha1").update(storeKey).digest("hex").slice(0, 16);

/** Nouvel identifiant d'envoi (+ chemin disque). `name` sert juste à l'extension. */
export function newUpload(storeKey: string, name: string, size: number): { id: string; abs: string } | null {
  const ext = (name.match(/\.([a-z0-9]+)$/i)?.[1] ?? "mp4").toLowerCase();
  if (!Number.isInteger(size) || size <= 0 || size > MAX_UPLOAD_BYTES) return null;
  const id = `${crypto.randomBytes(16).toString("hex")}-${size}.${ext}`;
  if (!ID_RE.test(id)) return null;
  return { id, abs: path.join(uploadDir(), `${keyPrefix(storeKey)}__${id}`) };
}

/** Chemin d'un envoi DE CE COMPTE (même vide / en cours), ou null si id invalide. */
export function uploadPath(storeKey: string, id: unknown): string | null {
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  return path.join(uploadDir(), `${keyPrefix(storeKey)}__${id}`);
}

/** Chemin d'un envoi DE CE COMPTE et COMPLET (taille reçue = taille
 *  annoncée), ou null (id invalide, absent ou envoi inachevé). */
export async function resolveUpload(storeKey: string, id: unknown): Promise<string | null> {
  if (typeof id !== "string" || !ID_RE.test(id)) return null;
  const abs = path.join(uploadDir(), `${keyPrefix(storeKey)}__${id}`);
  try { const st = await fs.stat(abs); return st.isFile() && st.size > 0 && st.size === declaredSize(id) ? abs : null; } catch { return null; }
}

export async function pendingUploads(storeKey: string): Promise<number> {
  const pre = `${keyPrefix(storeKey)}__`;
  try { return (await fs.readdir(uploadDir())).filter((f) => f.startsWith(pre)).length; } catch { return 0; }
}

/** Poids total RÉSERVÉ par les rushes en attente de ce compte : on compte la
 *  taille ANNONCÉE de chaque envoi (même vide) — ouvrir 40 envois vides puis
 *  les remplir ne contourne donc plus la limite. */
export async function pendingBytes(storeKey: string): Promise<number> {
  const pre = `${keyPrefix(storeKey)}__`;
  try {
    return (await fs.readdir(uploadDir())).filter((f) => f.startsWith(pre)).reduce((a, f) => a + declaredSize(f), 0);
  } catch { return 0; }
}

/**
 * Le disque peut-il recevoir ce rush ? Il faut sa place DEUX fois (l'envoi,
 * puis sa copie dans le projet au lancement) + une marge pour le reste du
 * serveur. Si la mesure échoue, on laisse passer (pas de faux refus).
 */
export async function diskHasRoomFor(bytes: number): Promise<boolean> {
  try {
    const st = await fs.statfs(uploadDir());
    return st.bavail * st.bsize >= bytes * 2 + DISK_MARGIN_BYTES;
  } catch { return true; }
}
