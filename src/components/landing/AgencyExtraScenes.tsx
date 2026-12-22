/* ══════════════════════════════════════════════════════════════
 * Carte de plus sous « Optimisé pour ton agence » (Bento.tsx) :
 *
 *  • ApiScene        — la clé API : une requête part, le ticket tourne,
 *                      le webhook « job.completed » arrive.
 *                      Réel : /api/v1/videos/duplicate + lib/api-webhooks.ts.
 *
 * Rejouées par `key={cycle}` comme les autres scènes. Préfixe CSS `ax-`.
 * Visuels neutres, aucune personne.
 * ══════════════════════════════════════════════════════════════ */

type L = "fr" | "en";

const CSS = `
@keyframes ax-in { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@keyframes ax-pop { 0% { opacity: 0; transform: scale(.85) } 100% { opacity: 1; transform: none } }
@keyframes ax-type { from { width: 0 } to { width: 100% } }
@keyframes ax-bar { from { transform: scaleX(0) } to { transform: scaleX(1) } }
@keyframes ax-grow { from { transform: scaleY(0) } to { transform: scaleY(1) } }
@keyframes ax-spin { to { transform: rotate(360deg) } }
@keyframes ax-out { to { opacity: 0 } }
@keyframes ax-draw { from { stroke-dashoffset: 220 } to { stroke-dashoffset: 0 } }
@media (prefers-reduced-motion: reduce) { .ax-scene * { animation-duration: 0s !important; animation-delay: 0s !important } }
`;
const at = (name: string, delay: number, dur = 0.45, extra: React.CSSProperties = {}): React.CSSProperties => ({
  animation: `${name} ${dur}s ${delay}s cubic-bezier(.2,.8,.2,1) both`,
  ...extra,
});

const Tick = () => (
  <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 6 9 17l-5-5" /></svg>
);

/* ── 1. Clé API ── */
export function ApiScene({ l }: { l: L }) {
  const fr = l === "fr";
  return (
    <div className="ax-scene w-full max-w-[300px] space-y-2" aria-hidden>
      <style>{CSS}</style>
      {/* La requête */}
      <div className="overflow-hidden rounded-control bg-ink p-3 font-mono text-[10px] leading-relaxed text-white/90 shadow-2">
        <div className="flex gap-1.5 pb-2">{[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 rounded-full bg-white/20" />)}</div>
        <span className="block overflow-hidden whitespace-nowrap" style={at("ax-type", 0.2, 0.9, { animationTimingFunction: "steps(30)" })}>
          <span className="text-success">POST</span> /api/v1/videos/duplicate
        </span>
        <span className="block overflow-hidden whitespace-nowrap text-white/60" style={at("ax-type", 1.1, 0.7, { animationTimingFunction: "steps(24)" })}>
          Bearer dflw_live_••••••
        </span>
        <span className="block overflow-hidden whitespace-nowrap text-white/60" style={at("ax-type", 1.8, 0.5, { animationTimingFunction: "steps(14)" })}>
          {"{ \"copies\": 10 }"}
        </span>
      </div>
      {/* Le ticket qui tourne puis le webhook */}
      <div className="flex items-center gap-2 rounded-control bg-surface px-3 py-2 shadow-1 ring-1 ring-line" style={at("ax-in", 2.4)}>
        <span className="relative grid h-4 w-4 shrink-0 place-items-center">
          <span className="absolute inset-0 rounded-full border-2 border-line border-t-primary" style={{ animation: "ax-spin .8s linear infinite, ax-out .2s 4.2s both" }} />
          <span className="absolute inset-0 grid place-items-center rounded-full bg-success text-white" style={at("ax-pop", 4.3, 0.3)}><Tick /></span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] font-semibold text-ink">webhook · job.completed</span>
          <span className="block h-1 overflow-hidden rounded-pill bg-line">
            <span className="block h-full origin-left rounded-pill bg-primary" style={at("ax-bar", 2.6, 1.7, { animationTimingFunction: "linear" })} />
          </span>
        </span>
        <span className="shrink-0 rounded-pill bg-success/10 px-1.5 py-0.5 text-[9px] font-bold text-success" style={at("ax-pop", 4.4, 0.3)}>{fr ? "10 copies" : "10 copies"}</span>
      </div>
      <div className="flex justify-center gap-1.5" style={at("ax-in", 4.7)}>
        {["Make", "n8n", fr ? "Ton code" : "Your code"].map((t) => (
          <span key={t} className="rounded-pill bg-surface px-2 py-0.5 text-[10px] font-semibold text-ink-muted ring-1 ring-line">{t}</span>
        ))}
      </div>
    </div>
  );
}
