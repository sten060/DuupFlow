// Accès à Fast Edit côté SERVEUR (pas seulement caché dans l'interface) :
// admins en prod, tout le monde en local. Partagé par toutes les routes
// /api/fast-edit/* — à assouplir le jour de l'ouverture aux users.
import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/guard";

export async function fastEditGate(): Promise<{ user: User; error?: undefined } | { error: NextResponse; user?: undefined }> {
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return { error: NextResponse.json({ error: "Non connecté." }, { status: 401 }) };
  if (!(process.env.NODE_ENV === "development" || isAdmin(user))) {
    return { error: NextResponse.json({ error: "Fast Edit est en construction." }, { status: 403 }) };
  }
  return { user };
}
