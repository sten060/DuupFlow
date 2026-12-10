/* ══════════════════════════════════════════════════════════════════════
 * <Badge> — LA pastille DuupFlow.
 * ----------------------------------------------------------------------
 * Une seule forme : pilule, hauteur 24 px, padding fixe, texte 12 px / 500.
 * Sert à ÉTIQUETER : statut (« Terminé »), plan (« Pro »), tag (« Nouveau »).
 * Une pastille n'est JAMAIS cliquable : si on clique dessus, c'est un <Button>.
 *
 * Variantes de couleur :
 *   neutral → info sans importance particulière (« Brouillon », « Bêta »)
 *   primary → info liée à la marque (« API + MCP inclus », « Actif »)
 *   accent  → nouveauté / offre (« Nouveau », « Pro », « Populaire »)
 *   success → état réussi (« Terminé », « Payé »)
 *   warning → attention (« Bientôt épuisé », « En attente »)
 *   danger  → erreur (« Échec », « Impayé »)
 *
 * Doc : docs/design-system.md#pastilles
 * ══════════════════════════════════════════════════════════════════════ */

import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type BadgeVariant = "neutral" | "primary" | "accent" | "success" | "warning" | "danger";

const VARIANTS: Record<BadgeVariant, string> = {
  neutral: "bg-ink/[0.06] text-ink-muted",
  primary: "bg-primary/10 text-primary",
  accent: "bg-accent/10 text-accent",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
};

export function badgeClasses(variant: BadgeVariant = "neutral", className?: string) {
  return cx(
    "inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-field px-3 text-sm font-medium",
    VARIANTS[variant],
    className,
  );
}

export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "onClick"> & {
  variant?: BadgeVariant;
  /** Petite icône ou point de statut avant le texte. */
  icon?: ReactNode;
  /** Point coloré de statut (ex. « En ligne »). */
  dot?: boolean;
};

export function Badge({ variant = "neutral", icon, dot, className, children, ...rest }: BadgeProps) {
  return (
    <span className={badgeClasses(variant, className)} {...rest}>
      {dot && <span aria-hidden className="h-1.5 w-1.5 rounded-pill bg-current" />}
      {icon}
      {children}
    </span>
  );
}

export default Badge;
