"use client";

/* ══════════════════════════════════════════════════════════════
 * Deux blocs MARKETING de la partie produit (home). Pas d'explication :
 * de l'envie, du volume, un bouton. Pas de pastille en tête.
 *
 *  • RepostHypeSection — après « Reposter · Variantes », sur une bande de
 *    couleur. Panneau sombre « moteur de repost » : la vidéo source dans un
 *    anneau lumineux, un compteur qui grimpe, et 5 comptes dont le fil se
 *    remplit EN CONTINU de copies (colonnes qui défilent à des vitesses
 *    différentes). Message : une vidéo → plusieurs comptes, plusieurs fois
 *    par compte, en volume (pas du multi-plateforme).
 *
 *  • RecreateHypeSection — après « Recréer · Fast Edit », sur le fond blanc
 *    quadrillé de la page. Panneau sombre « moteur de montage » : le rush
 *    brut (forme d'onde qui bat), le cœur DuupFlow qui tourne, et un mur de
 *    vidéos montées en perspective qui défile sans fin.
 *
 * Chiffre : 400 = 1 lot de 40 vidéos (limite d'import) × 10 copies.
 * Visuel neutre (bureau : seule image du projet sans personne). Animations
 * transform / opacity uniquement, aucune réaction au survol, en pause hors
 * écran, figées en prefers-reduced-motion. Aucune promesse « indétectable ».
 * ══════════════════════════════════════════════════════════════ */

import { useEffect, useState } from "react";
import { Button } from "@/components/ui";
import { GradText, SECTION_LEAD, SECTION_TITLE } from "@/components/landing/shell";
import { useInView } from "@/components/landing/useInView";

type L = "fr" | "en";

const IMG = "/mock-rush.jpg";
const LOGO = "/logo-mark.png";

const CSS = `
@keyframes hy-up { from { transform: translateY(0) } to { transform: translateY(-50%) } }
@keyframes hy-down { from { transform: translateY(-50%) } to { transform: translateY(0) } }
@keyframes hy-spin { to { transform: rotate(360deg) } }
@keyframes hy-pulse { 0%, 100% { opacity: .55; transform: scale(1) } 50% { opacity: 1; transform: scale(1.06) } }
@keyframes hy-eq { 0%, 100% { transform: scaleY(.25) } 50% { transform: scaleY(1) } }
@keyframes hy-scan { from { left: 0% } to { left: 100% } }
@keyframes hy-blink { 0%, 100% { opacity: 1 } 50% { opacity: .3 } }
@keyframes hy-sweep { from { transform: translateX(-120%) } to { transform: translateX(320%) } }
.hy-up { animation: hy-up linear infinite }
.hy-down { animation: hy-down linear infinite }
.hy-spin { animation: hy-spin 4s linear infinite }
.hy-pulse { animation: hy-pulse 2.4s ease-in-out infinite }
.hy-eq { animation: hy-eq 1.1s ease-in-out infinite; transform-origin: bottom }
.hy-scan { animation: hy-scan 2.6s linear infinite }
.hy-blink { animation: hy-blink 1.4s ease-in-out infinite }
.hy-sweep { animation: hy-sweep 3.2s cubic-bezier(.6,0,.4,1) infinite }
.hy-off * { animation-play-state: paused !important }
@media (prefers-reduced-motion: reduce) {
  .hy-up, .hy-down, .hy-spin, .hy-pulse, .hy-eq, .hy-scan, .hy-blink, .hy-sweep { animation: none }
}
`;

/* Bande de couleur (pause dans le scroll) — section Reposter. */
const BAND: React.CSSProperties = {
  background:
    "radial-gradient(45% 60% at 8% 20%, rgb(var(--ds-primary-rgb) / 0.16), transparent 70%)," +
    "radial-gradient(40% 60% at 92% 80%, rgb(var(--ds-accent-rgb) / 0.16), transparent 70%)," +
    "linear-gradient(180deg, rgb(var(--ds-primary-rgb) / 0.07), rgb(var(--ds-accent-rgb) / 0.09))," +
    "var(--ds-bg)",
};
/* Panneau sombre : halos de marque + fine grille, façon écran d'app premium. */
const PANEL: React.CSSProperties = {
  background:
    "radial-gradient(50% 70% at 0% 0%, rgb(var(--ds-primary-rgb) / 0.45), transparent 70%)," +
    "radial-gradient(45% 70% at 100% 100%, rgb(var(--ds-accent-rgb) / 0.40), transparent 70%)," +
    "linear-gradient(to right, rgb(255 255 255 / 0.04) 1px, transparent 1px) 0 0 / 40px 40px," +
    "linear-gradient(to bottom, rgb(255 255 255 / 0.04) 1px, transparent 1px) 0 0 / 40px 40px," +
    "var(--ds-ink)",
};
const FADE_Y: React.CSSProperties = {
  maskImage: "linear-gradient(180deg, transparent, #000 14%, #000 86%, transparent)",
  WebkitMaskImage: "linear-gradient(180deg, transparent, #000 14%, #000 86%, transparent)",
};
const RING: React.CSSProperties = {
  background: "conic-gradient(from 0deg, var(--ds-primary), var(--ds-accent), transparent 40%, var(--ds-primary))",
};

/* Recadrages de la même scène : chaque vidéo a l'air différente. */
const CROPS: React.CSSProperties[] = [
  {},
  { transform: "scale(1.6)", transformOrigin: "45% 20%" },
  { transform: "scale(1.8)", transformOrigin: "12% 45%" },
  { transform: "scale(1.5)", transformOrigin: "65% 72%" },
  { transform: "scale(1.3) scaleX(-1)", transformOrigin: "50% 50%" },
  { transform: "scale(2)", transformOrigin: "70% 15%" },
];

/* Compteur qui grimpe (ease-out), marque une pause sur le total, puis repart.
   Tourne seulement quand la section est visible. */
function Counter({ to, run, ms = 2600 }: { to: number; run: boolean; ms?: number }) {
  const [n, setN] = useState(to);
  useEffect(() => {
    if (!run || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setN(to); return; }
    let raf = 0;
    let start = performance.now();
    const tick = (t: number) => {
      if (t - start > ms + 2200) start = t;
      const k = Math.min(1, (t - start) / ms);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, to, ms]);
  return <>{n}</>;
}

const Tick = () => (
  <svg viewBox="0 0 24 24" className="h-2 w-2" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
);

/* ─────────────────────── REPOSTER ─────────────────────── */

const ACCOUNTS = ["@ma.marque", "@ma.marque.fr", "@ma.marque.daily", "@ma.marque.clips", "@ma.marque.us"];
const SPEEDS = [22, 28, 19, 25, 31]; // s par tour : chaque fil défile à son rythme

/* Le fil d'un compte, qui se remplit en continu (liste doublée = boucle sans couture). */
function Feed({ k, fr }: { k: number; fr: boolean }) {
  const posts = Array.from({ length: 6 }, (_, i) => i);
  const tile = (i: number, key: string) => (
    <div key={key} className="relative aspect-[9/16] w-full overflow-hidden rounded-field bg-black ring-1 ring-white/10">
      <img src={IMG} alt="" className="h-full w-full object-cover" style={{ filter: `saturate(${105 + ((i + k) % 4) * 6}%) brightness(${96 + ((i * 3 + k) % 5) * 2}%)` }} />
      <span className="absolute left-1/2 top-[10%] w-max max-w-[90%] -translate-x-1/2 rounded-[2px] bg-white px-0.5 text-center text-[5px] font-semibold leading-tight text-ink">
        {fr ? "Le hack secret" : "The secret hack"}
      </span>
      <span className="absolute bottom-1 left-1 grid h-3 w-3 place-items-center rounded-full bg-success text-white"><Tick /></span>
    </div>
  );
  const col = (sub: number) => (
    <div className="hy-up flex min-w-0 flex-col gap-1.5" style={{ animationDuration: `${SPEEDS[k] + sub * 5}s`, animationDelay: `-${sub * 7 + k * 3}s` }}>
      {posts.map((i) => tile(i + sub * 2, `a${sub}${i}`))}
      {posts.map((i) => tile(i + sub * 2, `b${sub}${i}`))}
    </div>
  );
  return <div className="grid grid-cols-2 gap-1.5">{col(0)}{col(1)}</div>;
}

export function RepostHypeSection({ locale }: { locale: L }) {
  const fr = locale === "fr";
  const { ref, inView } = useInView<HTMLElement>("0px");
  return (
    <section ref={ref} id="repost-everywhere" className={`my-10 rounded-card px-6 py-14 sm:my-14 sm:py-16 ${inView ? "" : "hy-off"}`} style={BAND}>
      <style>{CSS}</style>
      <div className="mx-auto max-w-5xl">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className={SECTION_TITLE}>
            {fr ? "Ta vidéo qui marche, " : "Your winning video, "}<GradText>{fr ? "sur tous tes comptes." : "on all your accounts."}</GradText>
          </h2>
          <p className={`mx-auto mt-4 max-w-xl ${SECTION_LEAD}`}>
            {fr ? "Et autant de fois que tu veux sur chacun." : "And as many times as you like on each one."}
          </p>
        </div>

        <div aria-hidden className="relative mt-10 overflow-hidden rounded-card p-5 shadow-2 ring-1 ring-line sm:p-7" style={PANEL}>
          <div className="grid items-center gap-7 md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
            {/* La source + le volume */}
            <div className="flex flex-col items-center text-center">
              <div className="relative w-20 sm:w-28 md:w-32">
                <span className="hy-pulse absolute -inset-6 rounded-full blur-2xl" style={{ background: "radial-gradient(closest-side, rgb(var(--ds-primary-rgb) / .7), transparent)" }} />
                <div className="relative overflow-hidden rounded-card p-[2px]">
                  <span className="hy-spin absolute -inset-[60%]" style={RING} />
                  <div className="relative aspect-[9/16] overflow-hidden rounded-[14px] bg-black">
                    <img src={IMG} alt="" className="h-full w-full object-cover" />
                    <span className="absolute left-1/2 top-[10%] w-max max-w-[88%] -translate-x-1/2 rounded-[3px] bg-white px-1.5 py-0.5 text-center text-[9px] font-semibold leading-tight text-ink">
                      {fr ? "Le hack secret" : "The secret hack"}
                    </span>
                    <span className="hy-sweep absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  </div>
                </div>
              </div>
              <p className="mt-6 text-4xl font-semibold tracking-tight text-white tabular-nums"><Counter to={400} run={inView} /></p>
              <p className="mt-1 text-sm text-white/60">{fr ? "copies prêtes à poster" : "copies ready to post"}</p>
              <span className="mt-3 rounded-pill bg-white/10 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/15">
                {fr ? "40 vidéos × 10 copies" : "40 videos × 10 copies"}
              </span>
            </div>

            {/* Les comptes, dont le fil se remplit sans arrêt */}
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
              {ACCOUNTS.map((h, k) => (
                <div key={h} className={`min-w-0 ${k >= 3 ? "hidden sm:block" : ""}`}>
                  <div className="mb-2.5 flex items-center gap-1.5">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-gradient text-[10px] font-bold text-white">{k + 1}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-[11px] font-semibold text-white">{h}</span>
                      <span className="flex items-center gap-1 text-[9px] text-white/50"><span className="hy-blink h-1.5 w-1.5 rounded-full bg-success" />{fr ? "en ligne" : "live"}</span>
                    </span>
                  </div>
                  <div className="h-[280px] overflow-hidden sm:h-[320px]" style={FADE_Y}>
                    <Feed k={k} fr={fr} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-center">
          <Button href={fr ? "/fr/register" : "/register"}>{fr ? "Reposter ma vidéo" : "Repost my video"}</Button>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────── RECRÉER ─────────────────────── */

const HOOKS_FR = ["Arrête de poster comme ça", "Personne ne te dit ça", "J'ai testé 30 jours", "Regarde jusqu'au bout", "Erreur n°1", "Le secret", "POV", "3 astuces", "Avant / après", "Tu fais ça ?"];
const HOOKS_EN = ["Stop posting like this", "Nobody tells you this", "I tested it for 30 days", "Watch till the end", "Mistake #1", "The secret", "POV", "3 tips", "Before / after", "Do you do this?"];
const CAP_STYLES = ["bg-white text-ink", "bg-black text-white", "bg-primary text-white", "bg-accent text-white"];
const WALL_SPEEDS = [26, 21, 30, 24, 28, 22, 32, 25];

function WallColumn({ c, hooks, fr }: { c: number; hooks: string[]; fr: boolean }) {
  const items = Array.from({ length: 5 }, (_, i) => i + c * 5);
  const tile = (i: number, key: string) => (
    <div key={key} className="relative aspect-[9/16] w-full overflow-hidden rounded-field bg-black ring-1 ring-white/10">
      <img src={IMG} alt="" className="h-full w-full object-cover" style={CROPS[i % CROPS.length]} />
      <span className={`absolute left-1/2 top-[11%] w-max max-w-[88%] -translate-x-1/2 rounded-[2px] px-1 py-px text-center text-[6px] font-bold leading-tight ${CAP_STYLES[i % CAP_STYLES.length]}`}>
        {hooks[i % hooks.length]}
      </span>
      <span className="absolute bottom-[12%] left-1/2 -translate-x-1/2 whitespace-nowrap text-[7px] font-black uppercase text-white" style={{ WebkitTextStroke: "1.2px black", paintOrder: "stroke fill" }}>
        {i % 2 ? (fr ? "regarde" : "watch") : (fr ? "ça" : "this")}
      </span>
      <span className="absolute right-1 top-1 grid h-3 w-3 place-items-center rounded-full bg-success text-white"><Tick /></span>
    </div>
  );
  return (
    <div className={`${c % 2 ? "hy-down" : "hy-up"} flex flex-col gap-2`} style={{ animationDuration: `${WALL_SPEEDS[c]}s`, animationDelay: `-${c * 4}s` }}>
      {items.map((i) => tile(i, `a${i}`))}
      {items.map((i) => tile(i, `b${i}`))}
    </div>
  );
}

export function RecreateHypeSection({ locale }: { locale: L }) {
  const fr = locale === "fr";
  const hooks = fr ? HOOKS_FR : HOOKS_EN;
  const { ref, inView } = useInView<HTMLElement>("0px");
  return (
    <section ref={ref} id="recreate-many" className={`px-6 py-14 sm:py-20 ${inView ? "" : "hy-off"}`}>
      <style>{CSS}</style>
      <div className="mx-auto max-w-5xl">
        <div className="mx-auto max-w-3xl text-center">
          <h2 className={SECTION_TITLE}>
            {fr ? "1 rush brut = " : "1 raw clip = "}<GradText>{fr ? "des centaines de vidéos montées." : "hundreds of edited videos."}</GradText>
          </h2>
          <p className={`mx-auto mt-4 max-w-xl ${SECTION_LEAD}`}>
            {fr ? "Prêtes à poster. Sans ouvrir un logiciel de montage." : "Ready to post. Without opening editing software."}
          </p>
        </div>

        <div aria-hidden className="relative mt-10 overflow-hidden rounded-card p-5 shadow-2 ring-1 ring-line sm:p-7" style={PANEL}>
          <div className="grid items-center gap-7 md:grid-cols-[220px_minmax(0,1fr)] md:gap-8">
            {/* Le rush brut → le cœur DuupFlow */}
            <div className="flex flex-col items-center">
              <div className="w-full max-w-[220px] overflow-hidden rounded-card bg-white/5 p-3 ring-1 ring-white/10 backdrop-blur">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold text-white/80">rush_brut.mov</span>
                  <span className="rounded-pill bg-white/10 px-1.5 py-px font-mono text-[9px] text-white/70">04:12</span>
                </div>
                {/* Forme d'onde qui bat + tête de lecture */}
                <div className="relative mt-3 flex h-10 items-end gap-[3px]">
                  {Array.from({ length: 22 }, (_, i) => (
                    <span key={i} className="hy-eq flex-1 rounded-pill bg-gradient-to-t from-primary to-accent" style={{ height: `${35 + ((i * 37) % 60)}%`, animationDelay: `${(i % 7) * 0.12}s` }} />
                  ))}
                  <span className="hy-scan absolute inset-y-0 w-0.5 rounded-pill bg-white shadow-1" />
                </div>
                <div className="mt-2 flex h-7 gap-px overflow-hidden rounded-field">
                  {CROPS.map((c, i) => (
                    <span key={i} className="relative flex-1 overflow-hidden bg-black">
                      <img src={IMG} alt="" className="h-full w-full object-cover" style={c} />
                    </span>
                  ))}
                </div>
              </div>

              {/* Le cœur qui tourne */}
              <div className="relative mt-6 grid h-20 w-20 place-items-center">
                <span className="hy-pulse absolute -inset-4 rounded-full blur-xl" style={{ background: "radial-gradient(closest-side, rgb(var(--ds-accent-rgb) / .7), transparent)" }} />
                <span className="absolute inset-0 overflow-hidden rounded-full">
                  <span className="hy-spin absolute -inset-[40%]" style={RING} />
                </span>
                <span className="relative grid h-[76px] w-[76px] place-items-center rounded-full bg-ink">
                  <img src={LOGO} alt="" className="h-8 w-8 object-contain" />
                </span>
              </div>
              <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-white">
                <span className="hy-blink h-2 w-2 rounded-full bg-success" />
                {fr ? "Montage en cours" : "Editing now"}
              </p>
              <p className="mt-1 text-xs text-white/60">{fr ? "Hooks, coupes, sous-titres, rythme" : "Hooks, cuts, subtitles, pacing"}</p>
            </div>

            {/* Le mur de vidéos montées, en perspective, qui défile sans fin */}
            <div className="relative h-[300px] overflow-hidden sm:h-[340px]" style={{ ...FADE_Y, perspective: "1200px" }}>
              <div className="grid h-full grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8" style={{ transform: "rotateX(14deg) rotateZ(-3deg) scale(1.08)", transformOrigin: "50% 40%" }}>
                {WALL_SPEEDS.map((_, c) => (
                  <div key={c} className={`min-w-0 ${c >= 6 ? "hidden lg:block" : c >= 4 ? "hidden sm:block" : ""}`}>
                    <WallColumn c={c} hooks={hooks} fr={fr} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 flex justify-center">
          <Button href={fr ? "/fr/register" : "/register"}>{fr ? "Monter mes vidéos" : "Edit my videos"}</Button>
        </div>
      </div>
    </section>
  );
}
