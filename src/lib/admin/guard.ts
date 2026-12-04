// Qui a le droit d'entrer dans l'espace admin ?
//   · ADMIN_USER_ID  : l'id Supabase du compte admin (déjà utilisé avant) ;
//   · ADMIN_EMAILS   : liste d'emails séparés par des virgules (plus simple).
// Aucun des deux défini → personne n'entre. Un non-admin voit une page 404 :
// on ne révèle même pas que l'espace existe.

import "server-only";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export function isAdmin(user: { id: string; email?: string | null } | null | undefined): boolean {
  if (!user) return false;
  const id = process.env.ADMIN_USER_ID?.trim();
  if (id && user.id === id) return true;
  const emails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return !!user.email && emails.includes(user.email.toLowerCase());
}

/** À appeler en tête de CHAQUE page admin (le layout seul ne suffit pas). */
export async function requireAdmin() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (!isAdmin(user)) notFound();
  return user;
}
