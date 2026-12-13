/**
 * Lancement FORCÉ de l'onboarding Fast Edit (intro + parcours guidé).
 *
 * Les comptes existants n'ont pas l'onboarding automatique (`enabled` faux) :
 * c'est le bouton du popup d'annonce (ou « Revoir la visite ») qui le demande.
 * Le drapeau vit dans sessionStorage pour survivre à la navigation vers le
 * module ; ModuleIntro le lit, l'efface et ouvre l'intro.
 */
const KEY = "duup_fe_onboarding";
export const FE_ONBOARDING_EVENT = "duup:fe-onboarding";

export function startFastEditOnboarding() {
  try { sessionStorage.setItem(KEY, "1"); } catch { /* sans stockage : pas d'onboarding forcé */ }
  window.dispatchEvent(new Event(FE_ONBOARDING_EVENT));
}
export function fastEditOnboardingForced(): boolean {
  try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function clearFastEditOnboarding() {
  try { sessionStorage.removeItem(KEY); } catch { /* rien */ }
}
