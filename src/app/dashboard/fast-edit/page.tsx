import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canUseFastEdit, fastEditPublic } from "@/lib/fast-edit/access";
import FastEditClient from "./FastEditClient";
import FastEditComingSoon from "./FastEditComingSoon";
import FastEditProGate from "./FastEditProGate";

// Fast Edit — accès décidé par lib/fast-edit/access.
// Construction : les users voient « en cours de construction ».
// Lancé (par défaut, coupe-circuit FAST_EDIT_PUBLIC=0) : Pro & Agence ont le module, les autres plans
// voient l'écran « Réservé Pro & Agence » avec le bouton pour passer Pro.
export const dynamic = "force-dynamic";

export default async function FastEditPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  // En local (next dev), l'écran est toujours visible pour pouvoir le tester.
  const preview = await canUseFastEdit(user);
  const pub = fastEditPublic();
  if (preview) return <FastEditClient userId={user.id} launched={pub} />;
  return pub ? <FastEditProGate /> : <FastEditComingSoon />;
}
