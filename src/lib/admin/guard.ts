// Qui a le droit d'entrer dans l'espace admin ? TROIS conditions :
//   1. être connecté ;
//   2. être sur la liste ADMIN_EMAILS (emails séparés par des virgules) —
//      vide → personne n'entre (ADMIN_USER_ID n'ouvre PLUS l'admin) ;
//   3. avoir confirmé par email (lien reçu, pass valable 12 h) — lib/admin/gate.
// Un compte hors liste voit une page 404 : on ne révèle même pas que l'admin existe.

import "server-only";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasAdminPass } from "@/lib/admin/gate";

export function isAdmin(user: { id: string; email?: string | null } | null | undefined): boolean {
  if (!user) return false;
  // ADMIN_EMAILS SEULEMENT (décision Sten 04/12) : l'ancien ADMIN_USER_ID pointait
  // vers son compte client classique et lui ouvrait l'admin — retiré volontairement.
  const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !!user.email && emails.includes(user.email.toLowerCase());
}

/** Conditions 1 + 2 seulement (page de confirmation par email). */
export async function requireAdminIdentity() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!isAdmin(user)) notFound();
  return user;
}

/** Les trois conditions. À appeler en tête de CHAQUE page et action admin. */
export async function requireAdmin() {
  const user = await requireAdminIdentity();
  if (!(await hasAdminPass(user.id))) redirect("/admin/acces");
  return user;
}
