// Accès à Fast Edit côté SERVEUR (pas seulement caché dans l'interface).
// Partagé par les pages, la sidebar et toutes les routes /api/fast-edit/*.
//
// LANCÉ PAR DÉFAUT (décision Sten 13/12/2026). La variable d'env
// FAST_EDIT_PUBLIC ne sert plus que de coupe-circuit :
//
//   • Refermé (FAST_EDIT_PUBLIC=0 sur Railway, sans redéployer) — ouvert à :
//       – tout le monde en local (next dev) ;
//       – les admins (ADMIN_EMAILS) ;
//       – les comptes de FAST_EDIT_OWNERS (emails séparés par des virgules ;
//         par défaut le compte de Sten) ET leurs invités (profiles.host_user_id).
//
//   • Lancé (par défaut, variable absente) — en plus des admins et owners :
//       – tout compte dont le plan EFFECTIF est Pro ou Agence (invité → plan de
//         l'hôte, impayé → free : voir effectivePlanForUser).
//     Les autres plans voient le module dans la sidebar mais tombent sur
//     l'écran « Réservé Pro & Agence » (FastEditProGate).
import "server-only";
import { feT } from "@/lib/fast-edit/server-msg";
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdmin } from "@/lib/admin/guard";
import { effectivePlanForUser } from "@/lib/usage";
import { hasProFeatures } from "@/lib/plans";

const DEFAULT_OWNERS = "sten.irlpro@gmail.com";
const owners = () => (process.env.FAST_EDIT_OWNERS ?? DEFAULT_OWNERS).split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Fast Edit est-il lancé pour les clients Pro & Agence ? Oui, sauf
 *  coupe-circuit FAST_EDIT_PUBLIC=0 (refermer en 1 clic sur Railway). */
export function fastEditPublic(): boolean {
  return process.env.FAST_EDIT_PUBLIC !== "0";
}

// Réponse gardée par compte : l'envoi d'une vidéo fait des centaines de
// requêtes (une par morceau), sans relire la base à chaque fois. Un refus est
// gardé moins longtemps : qui vient de passer Pro n'attend pas une minute.
const G = globalThis as unknown as { __feAccess?: Map<string, { ok: boolean; at: number }> };
const CACHE = (G.__feAccess ??= new Map());
const TTL_OK_MS = 60_000;
const TTL_NO_MS = 10_000;

export async function canUseFastEdit(user: Pick<User, "id" | "email"> | null | undefined): Promise<boolean> {
  if (!user) return false;
  const pub = fastEditPublic();
  // En local, tout est ouvert pendant la construction ; une fois lancé, le
  // local suit la vraie règle (pour tester l'écran Pro avec DEV_FORCE_FREE_PLAN).
  if ((!pub && process.env.NODE_ENV === "development") || isAdmin(user)) return true;
  const list = owners();
  if (user.email && list.includes(user.email.toLowerCase())) return true;
  const hit = CACHE.get(user.id);
  if (hit && Date.now() - hit.at < (hit.ok ? TTL_OK_MS : TTL_NO_MS)) return hit.ok;
  let ok = false;
  try {
    if (pub && hasProFeatures(await effectivePlanForUser(user.id))) {
      ok = true;
    } else {
      // Invité d'un compte autorisé : même accès que son hôte.
      const admin = createAdminClient();
      const { data: p } = await admin.from("profiles").select("is_guest, host_user_id").eq("id", user.id).single();
      if (p?.is_guest && p.host_user_id) {
        const { data: h } = await admin.auth.admin.getUserById(p.host_user_id as string);
        ok = !!h?.user?.email && list.includes(h.user.email.toLowerCase());
      }
    }
  } catch { ok = false; }
  CACHE.set(user.id, { ok, at: Date.now() });
  return ok;
}

export async function fastEditGate(): Promise<{ user: User; error?: undefined } | { error: NextResponse; user?: undefined }> {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return { error: NextResponse.json({ error: await feT("Non connecté.") }, { status: 401 }) };
  if (!(await canUseFastEdit(user))) {
    return fastEditPublic()
      ? { error: NextResponse.json({ error: await feT("Fast Edit est inclus dans les plans Pro et Agence."), code: "pro_required" }, { status: 403 }) }
      : { error: NextResponse.json({ error: await feT("Fast Edit est en construction.") }, { status: 403 }) };
  }
  return { user };
}
