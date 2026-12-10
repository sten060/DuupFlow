# DuupFlow — consignes pour les agents et les devs

## Design system (obligatoire)

**Toute UI DuupFlow utilise exclusivement les tokens et composants du design system — voir `docs/design-system.md`. Aucun style en dur.**

- Composants : `import { Button, Badge, Card, Input, Select, Textarea, Field } from "@/components/ui"`.
- Couleurs : classes `bg-canvas`, `bg-subtle`, `bg-surface`, `border-line`, `text-ink`, `text-ink-muted`, `primary`, `accent`, `success`, `warning`, `danger` (avec opacité : `bg-primary/10`). En style inline : `var(--ds-…)`.
- Arrondis : `rounded-field` (8) · `rounded-control` (12) · `rounded-card` (16) · `rounded-pill`.
- Ombres : `shadow-1`, `shadow-2`. Tailles : `text-xs` → `text-4xl` (`text-5xl` = titre du hero de la landing uniquement). Graisses : 400 → 700.
- Boutons : `primary` (action principale), `secondary` (le reste), `special` (CTA majeur, 1 max par écran), `danger` (supprimer / résilier). Une seule taille de bouton (pas de prop `size`) ; `fullWidth` pour étirer.
- Interdit : `#hex`, `rgb()`, palettes Tailwind (`indigo-500`, `gray-400`…), `text-[13px]`, `rounded-[20px]`, `shadow-[…]`, une autre police.

## Domaines

- Liens et URLs : toujours `https://www.duupflow.com` (avec www).
