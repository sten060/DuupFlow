// Lecture d'un corps JSON PLAFONNÉE : un envoi géant (500 Mo de JSON) est
// coupé net au lieu d'être chargé en mémoire avant toute vérification.
// Un template tient en ~2,5 Mo au maximum (4 images de 400 Ko + miniature).
import type { NextRequest } from "next/server";

export const TEMPLATE_BODY_MAX = 3_000_000;
export const RENDER_BODY_MAX = 1_000_000;

/** JSON du corps, `null` s'il est illisible, `"too_big"` s'il dépasse `max` octets. */
export async function readJsonCapped(req: NextRequest, max: number): Promise<unknown | null | "too_big"> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return "too_big";
  if (!req.body) return null;
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await reader.cancel().catch(() => {}); return "too_big"; }
    parts.push(value);
  }
  try { return JSON.parse(Buffer.concat(parts).toString("utf8")); } catch { return null; }
}
