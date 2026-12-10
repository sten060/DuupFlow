"use client";

/* Écran « on analyse tes réponses » de l'onboarding, entre la question du
   volume et « Comment as-tu connu DuupFlow ? ».

   Rejoue ce que le user vient de dire — son agence, les logos de ses réseaux,
   son volume par semaine — avec 3 lignes qui se cochent une à une, puis passe
   tout seul à l'étape suivante (~4,5 s). Aucun appel serveur : c'est une
   transition, les réponses sont enregistrées à la fin de l'onboarding. */

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import PlatformLogo, { type PlatformId } from "./PlatformLogo";

const LINE_MS = 1100; // délai entre deux lignes cochées
const LINES = 3;

export default function AnalyzeStep({
  agencyName,
  platforms,
  platformLabel,
  volumeLabel,
  locale,
  onDone,
}: {
  agencyName: string;
  platforms: PlatformId[];
  platformLabel: (id: PlatformId) => string;
  volumeLabel: string;
  locale: "fr" | "en";
  onDone: () => void;
}) {
  const en = locale === "en";
  // phase 0 → 3 : nombre de lignes cochées ; 4 = terminé (on enchaîne).
  const [phase, setPhase] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const raf = requestAnimationFrame(() => setShown(true));
    const timers = Array.from({ length: LINES + 1 }, (_, i) =>
      setTimeout(() => setPhase(i + 1), 700 + LINE_MS * i),
    );
    const done = setTimeout(onDone, 700 + LINE_MS * LINES + 700);
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); clearTimeout(done); };
    // onDone volontairement hors deps : l'animation ne doit jouer qu'une fois.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lines = en
    ? [
        `Analysing your ${platforms.length > 1 ? `${platforms.length} platforms` : "platform"}`,
        `Calibrating for ${volumeLabel} a week`,
        `Setting up the ${agencyName} workspace`,
      ]
    : [
        `Analyse de ${platforms.length > 1 ? `tes ${platforms.length} réseaux` : "ton réseau"}`,
        `Calibrage pour ${volumeLabel} par semaine`,
        `Préparation de l'espace ${agencyName}`,
      ];

  const progress = Math.min(phase, LINES) / LINES;

  return (
    <div aria-live="polite">
      <h1 className="mb-1.5 text-2xl font-bold tracking-tight text-ink">
        {en ? "Preparing your workspace…" : "On prépare ton espace…"}
      </h1>
      <p className="mb-8 text-sm leading-relaxed text-ink-muted">
        {en ? "We use your answers to set DuupFlow up for you." : "On utilise tes réponses pour régler DuupFlow pour toi."}
      </p>

      {/* Récap : agence, réseaux, volume */}
      <Card padding="lg" className={`transition-all duration-500 ${shown ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{en ? "Agency" : "Agence"}</p>
        <p className="mt-1 truncate text-xl font-semibold text-ink">{agencyName}</p>

        <p className="mt-5 text-xs font-medium uppercase tracking-wide text-ink-muted">{en ? "Platforms" : "Réseaux"}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {platforms.map((p, i) => (
            <span
              key={p}
              title={platformLabel(p)}
              className={`flex h-10 w-10 items-center justify-center rounded-control bg-subtle ring-1 ring-line transition-all duration-500 ${shown ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
              style={{ transitionDelay: `${200 + i * 120}ms` }}
            >
              <PlatformLogo id={p} className="h-6 w-6" />
            </span>
          ))}
        </div>

        <p className="mt-5 text-xs font-medium uppercase tracking-wide text-ink-muted">{en ? "Weekly volume" : "Volume par semaine"}</p>
        <p className="mt-1 text-base font-semibold text-primary">
          {volumeLabel} {en ? "pieces of content" : "contenus"}
        </p>
      </Card>

      {/* 3 lignes qui se cochent une à une */}
      <ul className="mt-6 space-y-3">
        {lines.map((label, i) => {
          const done = phase > i + 1 || (phase === i + 1 && phase > LINES);
          const active = phase === i + 1 && !done;
          const visible = phase >= i + 1 || i === 0;
          return (
            <li
              key={i}
              className={`flex items-center gap-3 text-sm transition-all duration-300 ${visible ? "opacity-100" : "opacity-30"}`}
            >
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-pill ${phase > i + 1 ? "bg-success text-white" : "bg-subtle ring-1 ring-line"}`}>
                {phase > i + 1 ? (
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                ) : (active || phase === i + 1) ? (
                  <span className="h-2.5 w-2.5 animate-spin rounded-pill border-2 border-primary border-t-transparent" />
                ) : null}
              </span>
              <span className={phase > i + 1 ? "text-ink" : "text-ink-muted"}>{label}</span>
            </li>
          );
        })}
      </ul>

      {/* Barre de progression */}
      <div className="mt-6 h-1.5 overflow-hidden rounded-pill bg-subtle">
        <div className="h-full rounded-pill bg-primary transition-all duration-700 ease-out" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}
