// Visuels des pages SEO « spoofer » (/instagram-spoofer, /tiktok-spoofer).
// Rendu serveur, tokens du design system uniquement, animations CSS sp-*
// (globals.css). Tous les chiffres et valeurs affichés sont des illustrations,
// signalés comme tels : aucune statistique réelle n'est inventée.

import { Badge } from "@/components/ui";

const FRAME = "/variation-1.jpg";

/* ── Icônes (traits 1.8, currentColor) ── */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const ICONS = {
  phone: <svg viewBox="0 0 24 24" {...P}><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg>,
  calendar: <svg viewBox="0 0 24 24" {...P}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  pin: <svg viewBox="0 0 24 24" {...P}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>,
  chip: <svg viewBox="0 0 24 24" {...P}><rect x="6" y="6" width="12" height="12" rx="2" /><path d="M9 2.5v3M15 2.5v3M9 18.5v3M15 18.5v3M2.5 9h3M2.5 15h3M18.5 9h3M18.5 15h3" /></svg>,
  sparkle: <svg viewBox="0 0 24 24" {...P}><path d="M12 3.5 13.8 9 19.5 10.8 13.8 12.6 12 18.5 10.2 12.6 4.5 10.8 10.2 9Z" /><path d="M18.5 3.5v3M17 5h3" /></svg>,
  hd: <svg viewBox="0 0 24 24" {...P}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M7 9.5v5M10 9.5v5M7 12h3M13.5 9.5v5h1.8a2.5 2.5 0 0 0 0-5Z" /></svg>,
  upload: <svg viewBox="0 0 24 24" {...P}><path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15" /></svg>,
  layers: <svg viewBox="0 0 24 24" {...P}><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></svg>,
  download: <svg viewBox="0 0 24 24" {...P}><path d="M12 4v11.5M7.5 11 12 15.5 16.5 11" /><path d="M4 15v3.5A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5V15" /></svg>,
  check: <svg viewBox="0 0 24 24" {...P}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>,
  alert: <svg viewBox="0 0 24 24" {...P}><path d="M12 4 21 19.5H3L12 4Z" /><path d="M12 10v4M12 17v.01" /></svg>,
};

export function IconTile({ icon, tone = "primary" }: { icon: React.ReactNode; tone?: "primary" | "accent" | "success" }) {
  const t = { primary: "bg-primary/10 text-primary", accent: "bg-accent/10 text-accent", success: "bg-success/10 text-success" }[tone];
  return <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control [&_svg]:h-5 [&_svg]:w-5 ${t}`}>{icon}</span>;
}

/* ── Le problème : original vs même fichier reposté ── */
export function ReachVisual({ platform }: { platform: "instagram" | "tiktok" }) {
  const name = platform === "instagram" ? "Reel" : "video";
  const rows = [
    { label: `Original ${name}`, sub: "First upload", width: "w-full", tone: "bg-primary", badge: <Badge variant="success" dot>Recommended</Badge> },
    { label: "Same file, reposted", sub: "Identical upload on another account", width: "w-[9%]", tone: "bg-danger", badge: <Badge variant="danger" dot>Duplicate</Badge> },
  ];
  return (
    <figure className="not-prose">
      <div className="rounded-card border border-line bg-surface p-5 shadow-2 sm:p-6">
        <p className="mb-5 text-xs font-semibold uppercase tracking-wide text-ink-muted">Reach (illustration)</p>
        <div className="space-y-5">
          {rows.map((r, i) => (
            <div key={r.label} className="flex items-center gap-4">
              <div className="relative w-12 shrink-0 overflow-hidden rounded-field border border-line">
                <img src={FRAME} alt="" loading="lazy" className={`aspect-[9/16] w-full object-cover ${i === 1 ? "opacity-60 grayscale" : ""}`} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-ink">{r.label}</p>
                    <p className="text-xs text-ink-muted">{r.sub}</p>
                  </div>
                  {r.badge}
                </div>
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-pill bg-subtle">
                  <div className={`sp-bar h-full rounded-pill ${r.tone} ${r.width}`} style={{ animationDelay: `${0.2 + i * 0.3}s` }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-muted">Illustration only: real reach depends on the account and the content.</figcaption>
    </figure>
  );
}

/* ── Ce qui change : inspecteur de fichier, original vs copie ── */
const DIFF = [
  { k: "Device", a: "Editing app export", b: "iPhone 15 Pro", changed: true },
  { k: "Created", a: "Nov 02, 2026 · 14:10", b: "Dec 18, 2026 · 18:42", changed: true },
  { k: "Location", a: "—", b: "Austin, US · GPS", changed: true },
  { k: "Encoding", a: "Original settings", b: "Re-encoded", changed: true },
  { k: "Pixels", a: "Original", b: "Invisible noise layer", changed: true },
  { k: "Fingerprint", a: "a91f…3c07", b: "5be2…d81a", changed: true },
  { k: "Resolution", a: "1080 × 1920", b: "1080 × 1920", changed: false },
];

export function FileDiff() {
  return (
    <figure className="not-prose">
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-2">
        <div className="grid grid-cols-[0.9fr_1fr_1.15fr] border-b border-line bg-subtle text-xs font-semibold text-ink-muted">
          <span className="px-3 py-3 sm:px-4">Field</span>
          <span className="px-3 py-3 sm:px-4">Original</span>
          <span className="px-3 py-3 text-primary sm:px-4">DuupFlow copy</span>
        </div>
        {DIFF.map((r, i) => (
          <div key={r.k} className="grid grid-cols-[0.9fr_1fr_1.15fr] border-b border-line text-xs last:border-b-0 sm:text-sm">
            <span className="px-3 py-2.5 font-medium text-ink sm:px-4">{r.k}</span>
            <span className="break-words px-3 py-2.5 text-ink-muted sm:px-4">{r.a}</span>
            <span
              className={`sp-row flex flex-wrap items-center gap-1.5 px-3 py-2.5 font-semibold sm:px-4 ${r.changed ? "text-primary" : "text-success"}`}
              style={{ animationDelay: `${0.3 + i * 0.12}s` }}
            >
              <span className="break-words">{r.b}</span>
              {!r.changed && <span className="shrink-0 rounded-pill bg-success/10 px-1.5 py-0.5 text-xs">same</span>}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-muted">Illustration: values are examples. Picture and sound stay identical.</figcaption>
    </figure>
  );
}

/* ── Les 3 étapes : mini-écrans ── */
export function StepUpload({ platform }: { platform: "instagram" | "tiktok" }) {
  return (
    <div className="flex h-36 flex-col items-center justify-center gap-2 rounded-control border-2 border-dashed border-primary/30 bg-primary/5 p-4">
      <span className="text-primary [&_svg]:h-7 [&_svg]:w-7">{ICONS.upload}</span>
      <span className="rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink shadow-1">
        {platform === "instagram" ? "my-best-reel.mp4" : "my-best-tiktok.mp4"}
      </span>
      <span className="text-xs text-ink-muted">or import from Google Drive</span>
    </div>
  );
}

export function StepSettings() {
  return (
    <div className="flex h-36 flex-col justify-center gap-3 rounded-control border border-line bg-subtle p-4">
      <div className="flex items-center justify-between rounded-field border border-line bg-surface px-3 py-2">
        <span className="text-xs font-medium text-ink-muted">Copies per video</span>
        <span className="flex items-center gap-2 text-sm font-semibold text-ink">
          <span className="flex h-5 w-5 items-center justify-center rounded-pill bg-subtle text-ink-muted">−</span>10
          <span className="flex h-5 w-5 items-center justify-center rounded-pill bg-primary text-white">+</span>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1 rounded-field border border-line bg-surface p-1 text-center text-xs font-medium">
        <span className="rounded-field py-1.5 text-ink-muted">Light</span>
        <span className="rounded-field bg-primary py-1.5 text-white shadow-1">Balanced</span>
        <span className="rounded-field py-1.5 text-ink-muted">Strong</span>
      </div>
    </div>
  );
}

export function StepDownload() {
  return (
    <div className="flex h-36 flex-col justify-center gap-2.5 rounded-control border border-line bg-subtle p-4">
      <div className="flex items-center gap-3 rounded-field border border-line bg-surface px-3 py-2.5 shadow-1">
        <span className="text-primary [&_svg]:h-5 [&_svg]:w-5">{ICONS.download}</span>
        <span className="flex-1 text-xs font-semibold text-ink">copies.zip</span>
        <span className="text-xs font-semibold text-success">Ready</span>
      </div>
      <div className="flex items-center gap-3 rounded-field border border-line bg-surface px-3 py-2.5 shadow-1">
        <img src="/google-drive.svg" alt="" className="h-5 w-5" />
        <span className="flex-1 text-xs font-semibold text-ink">Send to Google Drive</span>
        <span className="text-ink-muted [&_svg]:h-4 [&_svg]:w-4">{ICONS.check}</span>
      </div>
    </div>
  );
}

/* ── Variantes visibles : même vidéo, 3 posts différents ── */
const VARIANTS = [
  { caption: "wait for the end 😳", pos: "top-[14%]", style: "bg-surface text-ink", rot: "-rotate-6", y: "translate-y-4" },
  { caption: "nobody talks about this", pos: "top-[44%]", style: "bg-primary text-white", rot: "rotate-0", y: "-translate-y-2" },
  { caption: "SAVE THIS FOR LATER", pos: "bottom-[16%]", style: "bg-black/60 text-white tracking-wide", rot: "rotate-6", y: "translate-y-4" },
];

export function VariantFan({ platform }: { platform: "instagram" | "tiktok" }) {
  const icon = platform === "instagram" ? "/instagram%20(1)%20copie.png" : "/tik-tok%20copie.png";
  return (
    <figure className="not-prose">
      <div className="relative flex items-end justify-center gap-3 overflow-hidden rounded-card border border-line bg-gradient-to-br from-primary/5 via-surface to-accent/10 px-4 pb-10 pt-12 sm:gap-5">
        {VARIANTS.map((v, i) => (
          <div key={v.caption} className={`sp-lift relative w-[30%] max-w-[170px] ${v.rot} ${v.y}`}>
            <div className="relative aspect-[9/16] overflow-hidden rounded-card border-4 border-surface shadow-2">
              <img src={FRAME} alt="" loading="lazy" className="h-full w-full object-cover" />
              <span className={`absolute left-1/2 ${v.pos} w-[86%] -translate-x-1/2 rounded-field px-2 py-1 text-center text-xs font-bold leading-tight shadow-1 ${v.style}`}>
                {v.caption}
              </span>
              <span className="absolute bottom-2 left-2 hidden rounded-pill bg-black/50 px-2 py-0.5 text-xs font-semibold text-white sm:inline">Account {i + 1}</span>
            </div>
            {i === 1 && <img src={icon} alt="" className="absolute -right-3 -top-3 h-9 w-9 rounded-control bg-surface p-1.5 shadow-2" />}
          </div>
        ))}
      </div>
      <figcaption className="mt-3 text-center text-xs text-ink-muted">Same video, three different posts: each account gets its own caption.</figcaption>
    </figure>
  );
}
