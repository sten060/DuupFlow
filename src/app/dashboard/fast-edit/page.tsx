import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canUseFastEdit } from "@/lib/fast-edit/access";
import FastEditClient from "./FastEditClient";
import FastEditComingSoon from "./FastEditComingSoon";

// Fast Edit (BETA, en construction).
// Les users voient « en cours de construction » (la sidebar ouvre déjà une
// fenêtre, cette page couvre l'accès par l'URL). Les comptes autorisés
// (lib/fast-edit/access : admins, FAST_EDIT_OWNERS et leurs invités) voient
// le module tel qu'il avance.
export const dynamic = "force-dynamic";

export default async function FastEditPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // En local (next dev), l'écran est toujours visible pour pouvoir le tester.
  const preview = await canUseFastEdit(user);
  return preview ? <FastEditClient userId={user.id} /> : <FastEditComingSoon />;
}
