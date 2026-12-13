"use client";

// Le « pitch » de Fast Edit, partagé par le popup d'annonce et l'écran
// « Réservé Pro & Agence ». But : qu'un user comprenne EN UN REGARD.
//   • Avant → après : une vidéo brute, puis 3 versions avec du texte dessus
//     (1 seule sur mobile, sinon les téléphones sont trop petits pour être lus).
//   • 3 étapes en mots simples (pas de « template », « variante », « matrice »).
// L'image est une vraie prise brute (celle de la landing) ; les textes sont
// posés en CSS, dans 3 styles proches de ceux de Fast Edit.
import { useTranslation } from "@/lib/i18n/context";

const RAW = "/mock-rush.jpg";

function Phone({ children, dim = false, className = "" }: { children?: React.ReactNode; dim?: boolean; className?: string }) {
  return (
    <div className={`relative aspect-[9/16] w-full overflow-hidden rounded-card border border-line bg-subtle shadow-1 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={RAW} alt="" className={`absolute inset-0 h-full w-full object-cover ${dim ? "opacity-90 grayscale-[30%]" : ""}`} />
      {children}
    </div>
  );
}

/** Avant (vidéo brute) → après (versions avec texte). */
export function FastEditBeforeAfter() {
  const { t } = useTranslation();
  const P = (k: string) => t(`dashboard.fastEditAnnounce.${k}`);
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:grid-cols-[1fr_auto_3fr] sm:gap-4">
      {/* AVANT */}
      <div>
        <div className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-ink-muted">{P("before")}</div>
        <Phone dim />
        <div className="mt-2 text-center text-xs text-ink-muted">{P("beforeSub")}</div>
      </div>

      <div className="grid h-9 w-9 place-items-center rounded-pill bg-primary text-base font-bold text-white shadow-1" aria-hidden>→</div>

      {/* APRÈS */}
      <div>
        <div className="mb-2 text-center text-xs font-bold uppercase tracking-wider text-primary">{P("after")}</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          {/* Style 1 : texte natif Insta, fond blanc ligne par ligne */}
          <Phone>
            <div className="absolute inset-x-2 top-[38%] flex flex-col items-center text-center">
              {P("demo1").split("\n").map((l) => (
                <span key={l} className="rounded-field bg-white px-1.5 py-0.5 text-xs font-semibold leading-tight text-black">{l}</span>
              ))}
            </div>
          </Phone>
          {/* Style 2 : gros titre blanc */}
          <Phone className="hidden sm:block">
            <div className="absolute inset-x-2 top-[20%] text-center text-sm font-bold uppercase leading-tight text-white drop-shadow-md">
              {P("demo2")}
            </div>
          </Phone>
          {/* Style 3 : sous-titres, le mot dit s'allume */}
          <Phone className="hidden sm:block">
            <div className="absolute inset-x-2 bottom-[22%] text-center text-xs font-bold uppercase leading-tight text-white drop-shadow-md">
              {P("demo3a")} <span className="rounded-field bg-primary px-1 text-white">{P("demo3b")}</span>
            </div>
          </Phone>
        </div>
        <div className="mt-2 text-center text-xs font-medium text-ink">{P("afterSub")}</div>
      </div>
    </div>
  );
}

/** Les 3 étapes, en mots de tous les jours. */
export function FastEditSteps() {
  const { t } = useTranslation();
  const steps = [1, 2, 3].map((n) => ({ n, t: t(`dashboard.fastEditAnnounce.s${n}t`), d: t(`dashboard.fastEditAnnounce.s${n}d`) }));
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {steps.map((s) => (
        <div key={s.n} className="flex items-start gap-3 rounded-card border border-line bg-subtle p-4">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-pill bg-primary text-sm font-bold text-white">{s.n}</span>
          <div>
            <div className="text-sm font-bold text-ink">{s.t}</div>
            <div className="mt-0.5 text-xs leading-snug text-ink-muted">{s.d}</div>
          </div>
        </div>
      ))}
    </div>
  );
}
