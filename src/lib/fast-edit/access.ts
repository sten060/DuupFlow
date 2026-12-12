// Accès à Fast Edit côté SERVEUR (pas seulement caché dans l'interface).
// Ouvert pendant la construction à :
//   • tout le monde en local (next dev) ;
//   • les admins (ADMIN_EMAILS) ;
//   • les comptes de FAST_EDIT_OWNERS (emails séparés par des virgules ;
//     par défaut le compte de Sten) ET leurs invités (profiles.host_user_id).
// Partagé par les pages, la sidebar et toutes les routes /api/fast-edit/*.
import "server-only";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin/guard";

const DEFAULT_OWNERS = "sten.irlpro@gmail.com";
const owners = () => (process.env.FAST_EDIT_OWNERS ?? DEFAULT_OWNERS).split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

// Réponse gardée 60 s par compte : l'envoi d'une vidéo fait des centaines
// de requêtes (une par morceau), sans relire la base à chaque fois.
const G = globalThis as unknown as { __feAccess?: Map<string, { ok: boolean; at: number }> };
const CACHE = (G.__feAccess ??= new Map());
const TTL_MS = 60_000;

export async function canUseFastEdit(user: Pick<User, "id" | "email"> | null | undefined): Promise<boolean> {
  if (!user) return false;
  if (process.env.NODE_ENV === "development" || isAdmin(user)) return true;
  const list = owners();
  if (user.email && list.includes(user.email.toLowerCase())) return true;
  const hit = CACHE.get(user.id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.ok;
  let ok = false;
  try {
    // Invité d'un compte autorisé : même accès que son hôte.
    const admin = createAdminClient();
    const { data: p } = await admin.from("profiles").select("is_guest, host_user_id").eq("id", user.id).single();
    if (p?.is_guest && p.host_user_id) {
      const { data: h } = await admin.auth.admin.getUserById(p.host_user_id as string);
      ok = !!h?.user?.email && list.includes(h.user.email.toLowerCase());
    }
  } catch { ok = false; }
  CACHE.set(user.id, { ok, at: Date.now() });
  return ok;
}

export async function fastEditGate(): Promise<{ user: User; error?: undefined } | { error: NextResponse; user?: undefined }> {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Non connecté." }, { status: 401 }) };
  if (!(await canUseFastEdit(user))) {
    return { error: NextResponse.json({ error: "Fast Edit est en construction." }, { status: 403 }) };
  }
  return { user };
}
