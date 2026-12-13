// Fast Edit — éditeur de template (grande page plein écran).
//   /dashboard/fast-edit/template            → nouveau template
//   /dashboard/fast-edit/template?id=<uuid>  → modifier un template perso
//   /dashboard/fast-edit/template?from=<id>  → dupliquer un style DuupFlow ou un template public
//   /dashboard/fast-edit/template?draft=1    → ouvrir un brouillon (ex. résultat d'un clonage)
// Même accès que la page Fast Edit (lib/fast-edit/access).

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { canUseFastEdit, fastEditPublic } from "@/lib/fast-edit/access";
import TemplateStudio from "./TemplateStudio";
import FastEditComingSoon from "../FastEditComingSoon";
import FastEditProGate from "../FastEditProGate";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login");
  const preview = await canUseFastEdit(user);
  if (preview) return <TemplateStudio />;
  return fastEditPublic() ? <FastEditProGate /> : <FastEditComingSoon />;
}
