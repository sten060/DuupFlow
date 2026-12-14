"use client";

/**
 * INTRO DE MODULE — la fenêtre qui explique le module AVANT d'y toucher.
 *
 * Le parcours guidé montre où cliquer ; il ne dit pas ce qu'on est en train de
 * faire. Quelqu'un qui arrive sur « Duplication vidéo » sans savoir ce que le
 * module produit suit les flèches sans comprendre, et n'y revient pas.
 *
 * D'où cette fenêtre pleine page, une seule fois par module, le jour où le user
 * l'ouvre :
 *   · Vidéos — deux écrans : le concept, puis les modes de duplication ;
 *   · Images — un seul écran.
 *
 * « Une seule fois » est stocké en base (profiles.onboarding_progress) comme le
 * reste de l'onboarding : le user ne la revoit pas, même sur un autre appareil.
 * Elle ne s'affiche pas non plus pour les comptes existants (`enabled`).
 *
 * Montée dans le layout du dashboard, elle passe DEVANT le parcours guidé et le
 * coach de module (voir introStore.ts) — un seul guide à l'écran.
 */

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Button, Card } from "@/components/ui";
import { useOnboarding } from "./OnboardingProvider";
import { setIntroOuverte } from "./introStore";
import { PARCOURS, type CleParcours } from "./parcours";
import { FastEditBeforeAfter } from "../fast-edit/FastEditPitch";
import { FE_ONBOARDING_EVENT, clearFastEditOnboarding, fastEditOnboardingForced } from "./fastEditOnboarding";

type Ecran = {
  /** Préfixe des clés i18n sous `onb.intro.*` (…t, …b, …p1/p2/p3). */
  cle: string;
  /** Nombre de puces à afficher (clés …p1, …p2, …). */
  puces?: number;
  /** Deux blocs côte à côte (les modes de duplication). */
  blocs?: string[];
  ctaKey: string;
};

type Intro = {
  area: string;
  route: string;
  /** Teinte du module — token du design system. */
  accent: "primary" | "accent";
  /**
   * Parcours à enchaîner quand la fenêtre se ferme, s'il n'y en a pas déjà un.
   *
   * Le user choisit UN chemin sur la carte d'accueil ; le jour où il ouvre
   * l'autre module de lui-même, il n'a jamais rien vu de celui-là. On reprend
   * donc le parcours correspondant, mais à partir de l'étape qui se joue sur
   * cette page : lui montrer comment arriver là où il est déjà serait absurde.
   * Une seule fois, puisque la fenêtre elle-même ne revient jamais.
   */
  parcours?: CleParcours;
  /** Bandeau à logos plutôt que simple étiquette (Éditeur IA). */
  logos?: boolean;
  /** Étiquette du bandeau (clé sous onb.intro.*), si pas de logos. */
  tag?: string;
  /** Image « avant → après » sous le chapeau (Fast Edit). */
  visuel?: "fastEdit";
  /** N'ouvrir que si cette ancre est sur la page (ex. Fast Edit : pas sur
   *  l'écran « Réservé Pro & Agence », où il n'y a rien à montrer). */
  requiresAnchor?: string;
  /** Peut être demandée hors onboarding automatique (popup d'annonce). */
  forcable?: boolean;
  ecrans: Ecran[];
};

/** L'icône de l'Éditeur IA, la même que dans la barre latérale. */
const IconeEditeur = (
  <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M15 4V2" /><path d="M15 16v-2" /><path d="M8 9h2" /><path d="M20 9h2" /><path d="M17.8 11.8 19 13" /><path d="M15 9h0" /><path d="M17.8 6.2 19 5" /><path d="m3 21 9-9" /><path d="M12.2 6.2 11 5" />
  </svg>
);

const INTROS: Intro[] = [
  {
    area: "intro-videos",
    parcours: "dup",
    route: "/dashboard/videos",
    accent: "primary",
    ecrans: [
      { cle: "vid1", puces: 3, ctaKey: "onb.intro.ok" },
      // Les deux cartes de la page, dans le même ordre : IA puis manuelle. Le
      // mode avancé (bandeau fin en bas de page) n'est cité que dans le texte.
      // Beta IA fermée → on retombe sur manuelle + avancé.
      { cle: "vid2", blocs: process.env.NEXT_PUBLIC_AI_AUTO_BETA === "1" ? ["ai", "simple"] : ["simple", "adv"], ctaKey: "onb.intro.go" },
    ],
  },
  {
    // Ouvre le parcours de l'Éditeur IA : le module d'abord, ses trois étapes
    // ensuite (panneaux du guide).
    area: "intro-ai-editor",
    parcours: "ai",
    route: "/dashboard/ai-editor",
    accent: "accent",
    logos: true,
    ecrans: [{ cle: "aie1", puces: 3, ctaKey: "onb.intro.go" }],
  },
  {
    area: "intro-images",
    parcours: "dup",
    route: "/dashboard/images",
    accent: "accent",
    ecrans: [{ cle: "img1", puces: 3, ctaKey: "onb.intro.go" }],
  },
  {
    // Fast Edit : nouvel inscrit à sa première visite, OU compte existant qui
    // a cliqué le bouton du popup d'annonce (forcable). Enchaîne le parcours.
    area: "intro-fast-edit",
    parcours: "fe",
    route: "/dashboard/fast-edit",
    accent: "primary",
    tag: "tagFastEdit",
    visuel: "fastEdit",
    requiresAnchor: "fe-videos",
    forcable: true,
    ecrans: [{ cle: "fe1", puces: 3, ctaKey: "onb.intro.go" }],
  },
];

export default function ModuleIntro() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { enabled, isSeen, markSeen, parcours, lancerParcours } = useOnboarding();

  const [actif, setActif] = useState<Intro | null>(null);
  const [ecran, setEcran] = useState(0);

  // Demande forcée (popup Fast Edit) arrivée alors qu'on est déjà sur la page.
  const [demande, setDemande] = useState(0);
  useEffect(() => {
    const f = () => setDemande((n) => n + 1);
    window.addEventListener(FE_ONBOARDING_EVENT, f);
    return () => window.removeEventListener(FE_ONBOARDING_EVENT, f);
  }, []);

  // Demande forcée déjà consommée sur cette page : l'effet peut se rejouer
  // (mode strict de React, rendu suivant) sans refermer la fenêtre.
  const forceeSur = useRef<string | null>(null);

  useEffect(() => {
    const intro = INTROS.find((i) => i.route === pathname);
    if (!intro) { forceeSur.current = null; setActif(null); return; }
    if (intro.forcable && fastEditOnboardingForced()) forceeSur.current = intro.area;
    const force = forceeSur.current === intro.area;
    if (!force && (!enabled || isSeen(intro.area))) { setActif(null); return; }
    const ouvrir = () => {
      if (force) clearFastEditOnboarding();
      setActif(intro);
      setEcran(0);
      markSeen(intro.area); // vue une fois = vue pour de bon
    };
    if (!intro.requiresAnchor) { ouvrir(); return; }
    // La page peut arriver bien après nous : en navigation, le pathname change
    // dès l'écran de chargement (dashboard/loading.tsx) et la vraie page n'est
    // peinte qu'une fois le serveur prêt (> 1 s en prod). On guette l'ancre
    // toutes les 200 ms, jusqu'à 10 s.
    const present = () => !!document.querySelector(`[data-tour-id="${intro.requiresAnchor}"]`);
    if (present()) { ouvrir(); return; }
    const debut = Date.now();
    const id = window.setInterval(() => {
      if (present()) { window.clearInterval(id); ouvrir(); }
      else if (Date.now() - debut > 10_000) { window.clearInterval(id); if (force) clearFastEditOnboarding(); }
    }, 200);
    return () => window.clearInterval(id);
    // isSeen change à chaque markSeen : le garder hors des dépendances évite de
    // refermer la fenêtre au moment même où on la marque.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, enabled, markSeen, demande]);

  /* La fenêtre ne surgit pas au chargement : la page s'installe d'abord, puis
     elle arrive en fondu. Un pop instantané par-dessus une page encore en train
     de se peindre est agressif — et on n'a rien vu de ce qu'on nous explique. */
  const [entree, setEntree] = useState(false);
  useEffect(() => {
    if (!actif) { setEntree(false); return; }
    const id = window.setTimeout(() => setEntree(true), 420);
    return () => window.clearTimeout(id);
  }, [actif]);

  // Le parcours guidé et le coach s'effacent tant que l'intro est là.
  useEffect(() => {
    setIntroOuverte(!!actif);
    return () => setIntroOuverte(false);
  }, [actif]);

  useEffect(() => {
    if (!actif) return;
    const surTouche = (e: KeyboardEvent) => { if (e.key === "Escape") { forceeSur.current = null; setActif(null); } };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [actif]);

  if (!actif) return null;

  const e = actif.ecrans[ecran];
  const dernier = ecran >= actif.ecrans.length - 1;
  const k = (suffixe: string) => `onb.intro.${e.cle}${suffixe}`;

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center px-4"
      style={{
        background: "rgb(0 0 0 / 0.5)",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        opacity: entree ? 1 : 0,
        transition: "opacity .32s ease",
      }}
    >
      <div
        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-card border border-line bg-surface px-6 py-9 shadow-2 sm:px-12 sm:py-11"
        style={{
          opacity: entree ? 1 : 0,
          transform: entree ? "translateY(0) scale(1)" : "translateY(10px) scale(.985)",
          transition: "opacity .34s ease, transform .34s cubic-bezier(.16,1,.3,1)",
        }}
      >
        {/* Bandeau : de quel module on parle, et où on en est */}
        {actif.logos ? (
          // Éditeur IA : les deux visages du module, l'outil et le Claude du
          // user. Une étiquette texte ne dirait pas que c'est SON Claude.
          <div className="mb-7 flex items-center gap-3">
            <span className="grid h-14 w-14 place-items-center rounded-card bg-accent text-white shadow-1">
              {IconeEditeur}
            </span>
            <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-card bg-white">
              {/* Le PNG a sa propre marge : on le recadre pour que la marque
                  pèse autant à l'œil que l'icône violette à côté. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/claude-ai-logo-rounded-hd-free-png-1.webp" alt="Claude" className="h-full w-full scale-[1.22] object-cover" />
            </span>
            <Badge variant="neutral" className="ml-1">
              {t("onb.intro.tagAiEditor")}
            </Badge>
          </div>
        ) : (
          <div className="mb-6 flex items-center gap-2.5">
            <Badge variant={actif.accent}>
              {t(`onb.intro.${actif.tag ?? (actif.area === "intro-videos" ? "tagVideo" : "tagImage")}`)}
            </Badge>
            {actif.ecrans.length > 1 && (
              <span className="text-xs font-semibold text-ink-muted">
                {ecran + 1}/{actif.ecrans.length}
              </span>
            )}
          </div>
        )}

        <h2 className="mb-4 text-3xl font-bold leading-tight tracking-tight text-ink">{t(k("t"))}</h2>
        <p className="text-base leading-relaxed text-ink-muted">{t(k("b"))}</p>

        {actif.visuel === "fastEdit" && (
          <div className="mt-6 rounded-card border border-line bg-canvas p-4">
            <FastEditBeforeAfter />
          </div>
        )}

        {/* Écran « concept » : quelques puces, jamais un pavé */}
        {e.puces && (
          <ul className="mt-6 space-y-3">
            {Array.from({ length: e.puces }, (_, i) => (
              <li key={i} className="flex items-start gap-2.5 text-sm font-medium leading-snug text-ink">
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${actif.accent === "accent" ? "bg-accent" : "bg-primary"}`}
                >
                  ✓
                </span>
                {t(k(`p${i + 1}`))}
              </li>
            ))}
          </ul>
        )}

        {/* Écran « modes » : deux blocs côte à côte, un coup d'œil suffit */}
        {e.blocs && (
          <div className="mt-7 grid gap-4 sm:grid-cols-2">
            {e.blocs.map((b) => (
              <Card key={b} variant="subtle" padding="none" className="px-6 py-5">
                <p className="mb-1.5 text-base font-bold text-ink">{t(k(`${b}T`))}</p>
                <p className="text-sm leading-relaxed text-ink-muted">{t(k(`${b}B`))}</p>
              </Card>
            ))}
          </div>
        )}

        <Button
          fullWidth
          onClick={() => {
            if (!dernier) { setEcran((n) => n + 1); return; }
            forceeSur.current = null;
            setActif(null);
            // Enchaînement : la fenêtre a expliqué le module, le parcours
            // montre où cliquer dedans. Jamais par-dessus un parcours en cours.
            if (actif.parcours && !parcours) {
              const i = PARCOURS[actif.parcours].findIndex((e) => e.route === actif.route);
              if (i > -1) lancerParcours(actif.parcours, i);
            }
          }}
          className="mt-9"
        >
          {t(e.ctaKey)}
        </Button>
      </div>
    </div>
  );
}
