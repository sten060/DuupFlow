// Fast Edit — éditeur de template (grande page plein écran).
//   /dashboard/fast-edit/template            → nouveau template
//   /dashboard/fast-edit/template?id=<uuid>  → modifier un template perso
//   /dashboard/fast-edit/template?from=<id>  → dupliquer un style DuupFlow ou un template public
//   /dashboard/fast-edit/template?draft=1    → ouvrir un brouillon (ex. résultat d'un clonage)
// Même accès que la page Fast Edit : admins (et tout le monde en local).

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/guard";
import TemplateStudio from "./TemplateStudio";
import FastEditComingSoon from "../FastEditComingSoon";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) redirect("/login");
  const preview = process.env.NODE_ENV === "development" || isAdmin(user);
  return preview ? <TemplateStudio /> : <FastEditComingSoon />;
}
