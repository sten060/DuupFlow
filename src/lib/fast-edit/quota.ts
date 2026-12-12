// Fast Edit — contrôle d'abonnement, même règle que les autres modules qui
// produisent : le plan GRATUIT explore tout (templates, éditeur, aperçus) mais
// ne produit rien (402 « plan requis » → fenêtre d'upgrade côté client).
// Le QUOTA lui-même (1 montage = 1 vidéo, compteur partagé avec la
// duplication et l'Éditeur IA, Pro illimité) est réservé au lancement dans
// /api/fast-edit/render.
import type { NextResponse } from "next/server";
import { requirePaidPlan } from "@/lib/plan-gate";

export function fastEditPlanError(userId: string): Promise<NextResponse | null> {
  return requirePaidPlan(userId, "ai_editor");
}
