/* ══════════════════════════════════════════════════════════════════════
 * <Card> — LE bloc DuupFlow.
 * ----------------------------------------------------------------------
 * Arrondi 16 px (rounded-card), bordure standard, ombre niveau 1, fond surface.
 * Tout regroupement visuel (panneau, encart, tuile, carte tarif, modale…)
 * est une Card. Plus aucun bloc à angle droit.
 *
 * Variantes :
 *   default  → le cas normal, partout.
 *   subtle   → bloc secondaire posé SUR une carte (fond discret, sans ombre).
 *   glass    → RÉSERVÉE aux mises en avant de la landing (verre dépoli).
 *   featured → carte mise en avant (ex. plan recommandé) : bordure primaire + ombre 2.
 *
 * Padding : none · sm (16 px) · md (24 px, défaut) · lg (32 px).
 * `interactive` : la carte entière est cliquable (survol = bordure + ombre 2).
 *
 * Doc : docs/design-system.md#cartes
 * ══════════════════════════════════════════════════════════════════════ */

import { forwardRef, type HTMLAttributes } from "react";
import { cx } from "./cx";

export type CardVariant = "default" | "subtle" | "glass" | "featured";
export type CardPadding = "none" | "sm" | "md" | "lg";

const VARIANTS: Record<CardVariant, string> = {
  default: "border border-line bg-surface shadow-1",
  subtle: "border border-line bg-subtle",
  glass: "border border-white/70 bg-white/70 shadow-2 backdrop-blur-xl",
  featured: "border-2 border-primary bg-surface shadow-2",
};
const PADDING: Record<CardPadding, string> = { none: "", sm: "p-4", md: "p-6", lg: "p-8" };

export function cardClasses({
  variant = "default",
  padding = "md",
  interactive = false,
  className,
}: { variant?: CardVariant; padding?: CardPadding; interactive?: boolean; className?: string } = {}) {
  return cx(
    "rounded-card",
    VARIANTS[variant],
    PADDING[padding],
    interactive && "transition-[border-color,box-shadow] duration-150 hover:border-line-strong hover:shadow-2",
    className,
  );
}

export type CardProps = HTMLAttributes<HTMLDivElement> & {
  variant?: CardVariant;
  padding?: CardPadding;
  interactive?: boolean;
  /** Balise rendue (section, article, li…). Défaut : div. */
  as?: "div" | "section" | "article" | "li" | "aside";
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { variant, padding, interactive, as: Tag = "div", className, ...rest },
  ref,
) {
  const El = Tag as "div";
  return <El ref={ref} className={cardClasses({ variant, padding, interactive, className })} {...rest} />;
});

export default Card;
