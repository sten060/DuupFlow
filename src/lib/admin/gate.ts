// Porte d'entrée de l'admin : CONFIRMATION PAR EMAIL.
// Être connecté avec un email de la liste ne suffit pas : il faut en plus
// cliquer sur un lien reçu par email (valable 15 min, utilisable une fois).
// Le clic pose un « pass admin » (cookie signé, 12 h) lié à CE compte.
//
// Signatures HMAC : ADMIN_GATE_SECRET si défini, sinon une clé dérivée de la
// clé service Supabase (secrète, présente uniquement sur le serveur).

import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "duup_admin_pass";
export const LINK_TTL_MS = 15 * 60_000;
export const PASS_TTL_MS = 12 * 3600_000;

function secret(): string {
  const own = process.env.ADMIN_GATE_SECRET;
  if (own && own.length >= 16) return own;
  const base = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base) throw new Error("ADMIN_GATE_SECRET / SUPABASE_SERVICE_ROLE_KEY absents");
  return createHmac("sha256", base).update("duupflow-admin-gate-v1").digest("hex");
}

const sign = (kind: string, payload: string) => createHmac("sha256", secret()).update(`${kind}:${payload}`).digest("base64url");
function sameSig(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Liens déjà utilisés (un serveur unique → la mémoire suffit ; expirent en 15 min).
type GateState = { used: Map<string, number>; sent: Map<string, number[]> };
const S: GateState = ((globalThis as { __duupAdminGate?: GateState }).__duupAdminGate ??= { used: new Map(), sent: new Map() });

export function makeLinkToken(userId: string): string {
  const payload = `${userId}.${Date.now() + LINK_TTL_MS}.${randomBytes(12).toString("base64url")}`;
  return `${payload}.${sign("link", payload)}`;
}

/** Vérifie un lien ; `consume` le grille (à ne faire que pour le bon compte). */
export function checkLinkToken(token: string, userId: string, consume: boolean): "ok" | "invalid" | "expired" | "used" | "other_account" {
  const parts = token.split(".");
  if (parts.length !== 4) return "invalid";
  const [uid, exp, nonce, sig] = parts;
  if (!sameSig(sig, sign("link", `${uid}.${exp}.${nonce}`))) return "invalid";
  if (Date.now() > Number(exp)) return "expired";
  if (uid !== userId) return "other_account";
  for (const [n, e] of S.used) if (e < Date.now()) S.used.delete(n);
  if (S.used.has(nonce)) return "used";
  if (consume) S.used.set(nonce, Number(exp));
  return "ok";
}

export function makePassCookie(userId: string): { value: string; maxAge: number } {
  const payload = `${userId}.${Date.now() + PASS_TTL_MS}`;
  return { value: `${payload}.${sign("pass", payload)}`, maxAge: PASS_TTL_MS / 1000 };
}

/** Le navigateur a-t-il un pass admin valide pour CE compte ? */
export async function hasAdminPass(userId: string): Promise<boolean> {
  const raw = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!raw) return false;
  const parts = raw.split(".");
  if (parts.length !== 3) return false;
  const [uid, exp, sig] = parts;
  return uid === userId && Date.now() < Number(exp) && sameSig(sig, sign("pass", `${uid}.${exp}`));
}

/** Anti-spam : 1 email par minute, 5 par heure, par compte. */
export function canSendLink(userId: string): { ok: true } | { ok: false; waitSec: number } {
  const now = Date.now();
  const list = (S.sent.get(userId) ?? []).filter((t) => now - t < 3600_000);
  S.sent.set(userId, list);
  const last = list[list.length - 1];
  if (last && now - last < 60_000) return { ok: false, waitSec: Math.ceil((60_000 - (now - last)) / 1000) };
  if (list.length >= 5) return { ok: false, waitSec: Math.ceil((3600_000 - (now - list[0])) / 1000) };
  list.push(now);
  return { ok: true };
}
