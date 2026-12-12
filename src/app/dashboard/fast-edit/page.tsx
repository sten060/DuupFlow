import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/guard";
import FastEditClient from "./FastEditClient";
import FastEditComingSoon from "./FastEditComingSoon";

// Fast Edit (BETA, en construction).
// Les users voient « en cours de construction » (la sidebar ouvre déjà une
// fenêtre, cette page couvre l'accès par l'URL). Les admins (ADMIN_EMAILS)
// voient le module tel qu'il avance.
export const dynamic = "force-dynamic";

export default async function FastEditPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // En local (next dev), l'écran est toujours visible pour pouvoir le tester.
  const preview = process.env.NODE_ENV === "development" || isAdmin(user);
  return preview ? <FastEditClient /> : <FastEditComingSoon />;
}
