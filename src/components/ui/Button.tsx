"use client";

/* ══════════════════════════════════════════════════════════════════════
 * <Button> — LE bouton DuupFlow. Il n'en existe pas d'autre.
 * ----------------------------------------------------------------------
 * UNE SEULE TAILLE : 36 px de haut, texte 14 px medium (« Wave Reveal Button »
 * Framer choisi par Sten, réduit à sa demande). Pour l'adapter à une section :
 * `fullWidth` (étiré) ou un `className` ponctuel — cx() fusionne.
 *
 * primary / secondary / danger = « Wave Reveal » (CSS : globals.css, .ds-btn) :
 *   • au repos : le libellé + une flèche, la vague est entièrement cachée ;
 *   • au survol : la vague grossit et remplit tout le bouton, le libellé change
 *     de couleur, une 2e flèche glisse à la place de la 1re ;
 *   • au clic : libellé et flèche rétrécissent à 95 %.
 *   Couleurs :
 *   • primary   → fond bleu, texte blanc, vague BLANCHE (texte bleu au survol).
 *   • secondary → l'inverse : fond clair, texte encre, vague BLEUE (texte blanc au survol).
 *   • danger    → fond clair, texte rouge, vague ROUGE (supprimer, résilier).
 *   Pas de flèche (décision Sten) ; `arrow` existe mais reste à false par défaut.
 *
 * iconOnly (connexion, réseaux, fermer…) → pas de vague ni de flèche : un halo
 *   lumineux apparaît autour du bouton au survol (« Social Media Buttons » Framer).
 *
 * special → RARE, 1 MAXIMUM par écran (inscription, upgrade, CTA landing).
 *   Pilule claire + pastille bleue avec une flèche ; au survol la pastille
 *   s'étire sur tout le bouton, le texte glisse et la flèche pivote (↗).
 *
 * États : hover, focus visible, disabled, loading (spinner + désactivé).
 * Avec `href`, le bouton devient un lien qui GARDE le look de bouton. Un lien
 * texte dans une phrase n'est PAS un bouton : <a>/<Link> + `text-primary`.
 *
 * Doc : docs/design-system.md#boutons
 * ══════════════════════════════════════════════════════════════════════ */

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import Link from "@/components/LocaleLink";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "special" | "danger";

const BASE =
  "group/btn relative inline-flex cursor-pointer h-9 select-none items-center justify-center whitespace-nowrap " +
  "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 " +
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "ds-btn ds-btn--primary px-4 text-sm font-medium",
  secondary: "ds-btn ds-btn--secondary px-4 text-sm font-medium",
  danger: "ds-btn ds-btn--danger px-4 text-sm font-medium",
  // Plus grand que les autres (48 px, texte 16 px) : c'est LE CTA de l'écran.
  // Texte à gauche, pastille (36 px) collée à droite : pl-6 / pr-14.
  special:
    "h-12 overflow-hidden rounded-pill bg-surface pl-6 pr-14 text-base font-semibold text-ink shadow-2 transition-shadow duration-300 hover:shadow-none active:scale-[0.99]",
};

/* Ressort léger (rebond ~0.2), comme le bouton special d'origine. */
const SPRING = "duration-[600ms] ease-[cubic-bezier(0.34,1.36,0.64,1)]";

/** Classes d'un bouton — pour les rares cas où le composant ne peut pas être
 *  utilisé tel quel (ex. <label> d'upload, <a download>). Couleurs et forme
 *  identiques, mais sans la vague ni la flèche (elles ont besoin du composant). */
export function buttonClasses({
  variant = "primary",
  iconOnly = false,
  fullWidth = false,
  className,
}: { variant?: ButtonVariant; iconOnly?: boolean; fullWidth?: boolean; className?: string } = {}) {
  return cx(BASE, VARIANTS[variant], iconOnly && "ds-glow w-9 !px-0", fullWidth && "w-full", className);
}

const WAVE_PATH =
  "M50 2C66 0 82 6 92 20C100 32 99 48 96 62C92 78 82 92 66 97C52 101 36 98 24 90C10 81 1 66 2 50C3 34 10 18 24 9C32 4 41 3 50 2Z";

function ArrowIcon() {
  return (
    <svg viewBox="0 0 15 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M1 7h12.5M8 1.5 13.5 7 8 12.5" />
    </svg>
  );
}

/** Contenu « Wave Reveal » : vague + libellé + flèche qui glisse. */
function WaveInner({ children, arrow }: { children: ReactNode; arrow: boolean }) {
  return (
    <>
      <svg className="ds-btn__wave" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <path d={WAVE_PATH} fill="currentColor" />
      </svg>
      <span className="ds-btn__label">{children}</span>
      {arrow && (
        <span className="ds-btn__icon" aria-hidden>
          <span className="ds-btn__icon-track">
            <span className="ds-btn__arrow ds-btn__arrow--hover"><ArrowIcon /></span>
            <span className="ds-btn__arrow"><ArrowIcon /></span>
          </span>
        </span>
      )}
    </>
  );
}

function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cx("h-4 w-4 animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** Contenu du bouton special : texte + pastille-flèche qui s'étire au survol. */
function SpecialInner({ children, loading }: { children: ReactNode; loading?: boolean }) {
  return (
    <>
      <span className={cx("relative transition-[transform,opacity]", SPRING, "group-hover/btn:-translate-x-[150%] group-hover/btn:opacity-0")}>
        {children}
      </span>
      <span
        aria-hidden
        className={cx(
          "absolute bottom-1.5 right-1.5 top-1.5 flex w-9 items-center justify-center rounded-pill bg-primary text-white shadow-1 transition-[width]",
          SPRING,
          "group-hover/btn:w-[calc(100%-12px)]",
        )}
      >
        {loading ? (
          <Spinner />
        ) : (
          <svg
            viewBox="0 0 14 14"
            className={cx("h-4 w-4 transition-transform", SPRING, "group-hover/btn:-rotate-45 group-hover/btn:scale-125")}
            fill="currentColor"
          >
            <path d="M 10.653 7.875 L 0 7.875 L 0 6.125 L 10.653 6.125 L 5.753 1.225 L 7 0 L 14 7 L 7 14 L 5.753 12.775 Z" />
          </svg>
        )}
      </span>
    </>
  );
}

type CommonProps = {
  variant?: ButtonVariant;
  /** Bouton rond ne contenant qu'une icône (penser à aria-label). */
  iconOnly?: boolean;
  /** Étire le bouton sur toute la largeur disponible. */
  fullWidth?: boolean;
  /** Affiche un spinner et bloque le bouton. */
  loading?: boolean;
  /** Flèche animée après le libellé. Défaut : false (décision Sten : aucun bouton n'a de flèche). */
  arrow?: boolean;
  /** Icône avant / après le libellé (remplacent la flèche ; ignorées par `special`). */
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    /** Si présent, rend un lien (interne via LocaleLink, externe en nouvel onglet). */
    href?: string;
    /** Lien externe : force l'ouverture dans un nouvel onglet (défaut pour http…). */
    external?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", iconOnly, fullWidth, loading, arrow = false, leftIcon, rightIcon, className, children, href, external, type, disabled, ...rest },
  ref,
) {
  const special = variant === "special" && !iconOnly;
  const cls = buttonClasses({ variant, iconOnly, fullWidth, className });
  const content = special ? (
    <SpecialInner loading={loading}>{children}</SpecialInner>
  ) : iconOnly ? (
    // Bouton icône seule : pas de vague, juste le halo lumineux au survol (.ds-glow).
    <>{loading ? <Spinner /> : children}</>
  ) : (
    <WaveInner arrow={arrow && !leftIcon && !rightIcon && !loading}>
      {loading ? <Spinner /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </WaveInner>
  );

  if (href) {
    const isExternal = external ?? /^https?:\/\//.test(href);
    const linkProps = {
      className: cls,
      "aria-disabled": disabled || loading || undefined,
      onClick: rest.onClick as never,
      title: rest.title,
      "aria-label": rest["aria-label"],
      id: rest.id,
    };
    return isExternal ? (
      <a href={href} target="_blank" rel="noopener noreferrer" {...linkProps}>{content}</a>
    ) : (
      <Link href={href} {...linkProps}>{content}</Link>
    );
  }

  return (
    <button ref={ref} type={type ?? "button"} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {content}
    </button>
  );
});

export default Button;
