// src/lib/launch.ts
//
// Date de mise en service du NOUVEAU parcours d'arrivée : carte « par quoi tu
// veux commencer ? », parcours guidé, et 5 vidéos offertes le premier mois.
//
// ⚠️ Pourquoi une date de coupure, et pas seulement « compte de moins d'un
// mois » : les abonnés qui payaient DÉJÀ avant cette mise en service ont eu
// leur propre découverte du produit. Leur rejouer un onboarding est au mieux
// inutile, au pire condescendant — et leur offrir 5 vidéos, c'est offrir un
// cadeau de bienvenue à quelqu'un qui est là depuis des mois.
//
// Un seul repère pour les deux : le compte doit avoir été créé APRÈS.
export const NOUVEAU_PARCOURS_DEPUIS = "2026-09-08T00:00:00Z";

/** Ce compte relève-t-il du nouveau parcours (onboarding + crédits d'essai) ? */
export function compteNouveau(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && t >= new Date(NOUVEAU_PARCOURS_DEPUIS).getTime();
}

// Mise en ligne de « Claude intégré » dans l'Éditeur IA. L'annonce n'est
// montrée qu'aux comptes créés AVANT : les inscrits d'après le découvrent dans
// l'onboarding. ⚠️ Recaler sur l'heure réelle du déploiement.
/** Clé dans profiles.onboarding_progress : annonce déjà vue. */
export const ANNONCE_CLAUDE_INTEGRE = "announce-claude-builtin";

export const CLAUDE_INTEGRE_DEPUIS = "2026-11-04T06:06:00Z";

/** Compte existant au moment du lancement de Claude intégré ? */
export function compteAvantClaudeIntegre(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && t < new Date(CLAUDE_INTEGRE_DEPUIS).getTime();
}

// Case « Amélioration » de la sidebar (idées des users) : annoncée une fois aux
// comptes créés AVANT sa mise en ligne.
/** Clé dans profiles.onboarding_progress : annonce déjà vue. */
export const ANNONCE_AMELIORATION = "announce-feature-requests";

export const AMELIORATION_DEPUIS = "2026-11-09T05:30:00Z";

/** Compte existant au moment du lancement de la case « Amélioration » ? */
export function compteAvantAmelioration(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && t < new Date(AMELIORATION_DEPUIS).getTime();
}

// Mise à jour « Textes & Duplication IA » (captions, sous-titres, réglages par
// vidéo, templates, grille des rendus, Duplication IA beta) : annoncée une fois
// (UpdateAnnounceModal) aux comptes créés AVANT sa mise en ligne.
// ⚠️ Recaler sur l'heure réelle du déploiement.
/** Clé dans profiles.onboarding_progress : annonce déjà vue. */
export const ANNONCE_MAJ_TEXTES = "announce-update-textes";

export const MAJ_TEXTES_DEPUIS = "2026-11-18T12:47:00Z";

/** Compte existant au moment de la mise à jour « Textes & Duplication IA » ? */
export function compteAvantMajTextes(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && t < new Date(MAJ_TEXTES_DEPUIS).getTime();
}

// Lancement de Fast Edit pour les plans Pro & Agence (lancé par défaut, coupe-circuit FAST_EDIT_PUBLIC=0,
// voir lib/fast-edit/access). L'annonce (FastEditAnnounceModal) est montrée une
// fois à chaque compte créé AVANT le lancement : les Pro/Agence pour l'essayer,
// les autres plans pour le découvrir (bouton « Passer au Pro »). Les nouveaux
// inscrits n'ont pas de popup : l'intro du module (ModuleIntro) les accueille
// à leur première visite.
/** Clé dans profiles.onboarding_progress : annonce déjà vue. */
export const ANNONCE_FAST_EDIT = "announce-fast-edit";

/** ⚠️ À recaler sur le jour de la mise en ligne publique (= jour du push en prod). */
export const FAST_EDIT_DEPUIS = "2026-12-13T00:00:00Z";

/** Compte existant au moment du lancement public de Fast Edit ? */
export function compteAvantFastEdit(createdAt: string | null | undefined): boolean {
  if (!createdAt) return false;
  const t = new Date(createdAt).getTime();
  return Number.isFinite(t) && t < new Date(FAST_EDIT_DEPUIS).getTime();
}
