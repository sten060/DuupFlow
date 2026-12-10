# Design system DuupFlow

> **Règle d'or : toute interface DuupFlow utilise uniquement les tokens et les composants décrits ici. Aucune couleur, aucun arrondi, aucune ombre, aucune police en dur.**

| Quoi | Où |
| --- | --- |
| Valeurs (couleurs, arrondis, ombres, police) | `src/styles/tokens.css` |
| Branchement Tailwind | `tailwind.config.js` |
| Composants | `src/components/ui/` (`Button`, `Badge`, `Card`, `Input`/`Select`/`Textarea`/`Field`) |
| Styles globaux restants (verre, animations) | `src/app/globals.css` |

---

## 1. La marque en une phrase

DuupFlow, c'est **un outil pro, clair et rapide** : fond blanc, texte presque noir, **un bleu** pour agir, **un violet** pour signaler ce qui est nouveau ou premium, et le **dégradé bleu → violet** gardé pour les moments forts. Un peu de verre dépoli sur la landing, jamais dans le travail quotidien.

On ne réinvente rien : ce système **clarifie** l'identité existante (fond blanc, bleu/violet, touches de glassmorphism) en supprimant les variantes accumulées.

---

## 2. Tokens

### 🎨 Couleurs

Les couleurs sont des variables CSS en triplets RGB, branchées sur Tailwind : on écrit `bg-primary`, `text-ink-muted`, `border-line`, et on peut ajouter une opacité (`bg-primary/10`).

| Rôle | Classe Tailwind | Variable inline | Clair | Usage |
| --- | --- | --- | --- | --- |
| Fond de page | `bg-canvas` | `var(--ds-bg)` | `#FFFFFF` | Fond du site, du blog, de la doc |
| Fond discret | `bg-subtle` | `var(--ds-subtle)` | `#F5F6FA` | Sections alternées, fond du dashboard, bloc posé sur une carte |
| Surface | `bg-surface` | `var(--ds-surface)` | `#FFFFFF` | Cartes, modales, menus |
| Bordure | `border-line` | `var(--ds-line)` | `#E3E6EE` | **La** bordure standard |
| Bordure survol | `border-line-strong` | `var(--ds-line-strong)` | `#C8CDD9` | État survol d'une bordure, rien d'autre |
| Texte principal | `text-ink` | `var(--ds-ink)` | `#101216` | Titres, texte courant |
| Texte secondaire | `text-ink-muted` | `var(--ds-ink-muted)` | `#5B6170` | Descriptions, légendes, placeholders |
| **Primaire (bleu)** | `bg-primary` / `text-primary` | `var(--ds-primary)` | `#3B6CF6` | Actions, liens, focus, sélection |
| **Accent (violet)** | `bg-accent` / `text-accent` | `var(--ds-accent)` | `#7C5CFF` | « Nouveau », « Pro », mises en avant ponctuelles |
| Succès | `text-success` | `var(--ds-success)` | `#047857` | Terminé, payé, actif |
| Alerte | `text-warning` | `var(--ds-warning)` | `#B45309` | Attention, quota bientôt atteint |
| Erreur | `text-danger` | `var(--ds-danger)` | `#DC2626` | Échec, impayé, champ invalide |

**Dégradé de marque** — `bg-brand-gradient` / `var(--ds-gradient)` (135°, primaire → accent).
Réservé à : bouton `special`, **un** mot-clé dans un titre (`<GradText>`), le « Flow » du logo (`.dash-flow`, `<Brand>`). Jamais en fond de bloc, jamais sur un bouton ordinaire.

**Blanc et noir purs** (`white`, `black`) existent pour : texte sur fond coloré, voile de modale (`bg-black/50`), surimpressions vidéo.

**Mode sombre (dashboard)** — `<html data-theme="dark">` redéfinit les mêmes variables : un composant n'a **rien** à faire pour être compatible.

> Toutes les autres palettes Tailwind (`indigo-500`, `gray-400`, `emerald-…`) ont été **retirées** de la config : elles ne génèrent plus aucun style.

### ⭕ Arrondis — une seule échelle

| Classe | Valeur | Pour |
| --- | --- | --- |
| `rounded-field` | 8 px | Champs, cases, vignettes, petits éléments |
| `rounded-control` | 12 px | Boutons, onglets, menus déroulants |
| `rounded-card` | 16 px | Cartes, blocs, modales, sections encadrées |
| `rounded-pill` (= `rounded-full`) | pilule | Pastilles, avatars, points de statut |

Les anciens alias (`rounded-md`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`…) sont rabattus sur cette échelle, mais **écrire les noms sémantiques** dans le nouveau code. Plus aucun bloc à angle droit.

### 🌫️ Ombres et bordures

- `shadow-1` — niveau 1 : cartes, boutons primaires (posé sur la page).
- `shadow-2` — niveau 2 : éléments qui flottent (modales, menus, carte mise en avant, survol d'une carte cliquable).
- **Une seule bordure** : `border border-line` (1 px). `border-line-strong` uniquement au survol.

### 🔤 Typographie

**Une seule famille : General Sans** (Fontshare), pour les titres comme pour le texte, sur le site ET le dashboard. Seule exception : les blocs de **code** (doc API) utilisent la police monospace système (`font-mono`), rien n'est chargé.

Graisses autorisées : `font-normal` (400) · `font-medium` (500) · `font-semibold` (600) · `font-bold` (700).

| Classe | Taille | Rôle |
| --- | --- | --- |
| `text-xs` | 12 px | Légendes, pastilles, mentions |
| `text-sm` | 14 px | Texte d'interface, boutons, champs |
| `text-base` | 16 px | Texte courant |
| `text-lg` | 18 px | Chapô, intro de section |
| `text-xl` | 20 px | Titre de carte (H4) |
| `text-2xl` | 24 px | H3 |
| `text-3xl` | 28 → 40 px (fluide) | H2, titres de section |
| `text-4xl` | 36 → 60 px (fluide) | H1, hero |

`text-5xl` (44 → 88 px) est réservé au **titre du hero de la landing**. Pas d'autre taille : `text-[13px]`, `text-6xl`… sont interdits.

### 📏 Espacements

Échelle Tailwind standard, base **4 px** (`p-1` = 4 px, `p-2` = 8 px, `gap-6` = 24 px…). Éviter les valeurs arbitraires (`p-[13px]`).

---

## 3. Composants

```tsx
import { Button, Badge, Card, Input, Select, Textarea, Field } from "@/components/ui";
```

### 🔘 Boutons

**4 types, UNE seule taille.**

| Variante | Look | Quand l'utiliser | Quand NE PAS l'utiliser |
| --- | --- | --- | --- |
| `primary` | « Wave Reveal » : fond bleu, texte blanc, flèche. Au survol une vague blanche remplit le bouton, le texte passe en bleu, une 2e flèche glisse. Au clic, texte + flèche à 95 % | **L'action principale** d'un écran ou d'une modale | Pour 3 actions côte à côte (une seule est principale) |
| `secondary` | Le primary en couleurs inversées : fond clair, texte encre, vague bleue (texte blanc au survol) | Toutes les autres actions | Pour l'action que l'utilisateur doit faire en priorité |
| `special` | Pilule claire + pastille bleue avec une flèche. Au survol, la pastille s'étire sur tout le bouton, le texte glisse et la flèche pivote (↗) | **Rare** : CTA majeurs — inscription, upgrade, CTA de la landing. **1 maximum par écran**. Le « Commencer » de la barre de navigation est volontairement `primary` : il est sur tous les écrans, le `special` reste au CTA principal de la page | Dans le travail quotidien du dashboard, dans une liste, pour « Enregistrer » |
| `danger` | Même « Wave Reveal » : fond clair, texte rouge, vague rouge | Actions **destructives** : supprimer, résilier | Pour une simple annulation (« Annuler » = `secondary`) |

**Une seule taille** : 36 px de haut, coin superellipse 24 px, texte 14 px medium (copie du « Wave Reveal Button » Framer). **Aucun bouton n'a de flèche** (ni `rightIcon` flèche) — seul le `special` garde sa pastille-flèche.
- **Bouton icône seule** (`iconOnly` : connexion, fermer…) : pas de vague ni de flèche, un **halo lumineux** de la couleur du bouton apparaît au survol (classe `.ds-glow`, aussi utilisée par les boutons réseaux sociaux du footer avec leur couleur de marque). CSS de l'animation : `src/app/globals.css` (`.ds-btn`). Tous les boutons sont identiques par défaut.
- Pour l'adapter à une section : `fullWidth` (étiré sur toute la largeur) ou, exceptionnellement, un `className` (`"h-12 px-8 text-base"`).
États gérés par le composant : survol, focus visible (halo bleu), `disabled`, `loading` (spinner).

```tsx
<Button>Lancer la duplication</Button>
<Button variant="secondary" leftIcon={<DownloadIcon />}>Télécharger</Button>
<Button variant="special" href="/register">Commencer</Button>
<Button variant="secondary" iconOnly aria-label="Fermer"><XIcon /></Button>
<Button loading={saving}>Enregistrer</Button>
```

- Avec `href`, c'est un lien qui a l'air d'un bouton (interne → `LocaleLink`, externe → nouvel onglet).
- **Un lien texte n'est pas un bouton** : dans une phrase, `<Link className="text-primary hover:underline">`.
- Onglets, segments (« Mensuel / Annuel »), interrupteurs : ce sont des **contrôles**, pas des boutons. Ils utilisent `rounded-control`, `bg-subtle` pour le rail et `bg-surface shadow-1` pour l'élément actif.
- Besoin des classes sans le composant (ex. `<label>` d'upload) : `buttonClasses({ variant })` (pas pour `special`, dont la pastille animée a besoin du composant).

### 🏷️ Pastilles (`Badge`)

Un seul style : **28 px de haut, coins arrondis 8 px (`rounded-field`), texte 14 px en 500**.

| Variante | Exemple |
| --- | --- |
| `neutral` | « Brouillon », « Bêta », « 3 fichiers » |
| `primary` | « API + MCP inclus », « Actif », eyebrow de section |
| `accent` | « Nouveau », « Pro », « Populaire » |
| `success` | « Terminé », « Payé » |
| `warning` | « En attente », « Bientôt épuisé » |
| `danger` | « Échec », « Impayé » |

```tsx
<Badge variant="accent">Nouveau</Badge>
<Badge variant="success" dot>En ligne</Badge>
```

**Jamais cliquable.** Si ça se clique, c'est un `Button`. Pas de pastille géante, pas de pastille en dégradé.

### 🗂️ Cartes (`Card`)

Arrondi 16 px, bordure standard, ombre niveau 1, fond surface.

| Variante | Quand |
| --- | --- |
| `default` | Partout (panneaux, tuiles, cartes tarif, encarts) |
| `subtle` | Bloc secondaire posé **dans** une carte (fond discret, sans ombre) |
| `featured` | La carte mise en avant d'un groupe (plan recommandé) |
| `glass` | **Uniquement** sur la landing, pour les mises en avant sur fond coloré |

Padding : `none` · `sm` 16 px · `md` 24 px (défaut) · `lg` 32 px. `interactive` si la carte entière est cliquable.

```tsx
<Card>…</Card>
<Card variant="featured" padding="lg">Plan Pro</Card>
<Card as="article" interactive onClick={open}>…</Card>
```

Dans le dashboard, les zones de dépôt de fichiers gardent la classe CSS `.duup-glass` (même matière que `glass`, branchée sur les tokens).

### ✍️ Champs (`Input`, `Select`, `Textarea`, `Field`)

Un seul style : 40 px de haut, `rounded-field`, bordure standard, focus = bordure bleue + halo, erreur = bordure rouge.

```tsx
<Field label="Email" hint="On ne le partage jamais" error={err}>
  {(id) => <Input id={id} type="email" invalid={!!err} />}
</Field>
```

---

## 4. Exceptions assumées

- **Illustrations produit** (maquettes animées de la landing : `VariantStack`, `AgencyScenes`, `featureMockups`, `HelpVisuals`) : ce sont des dessins miniatures, elles gardent leurs petites tailles et couleurs d'illustration. Les couleurs de marque y passent quand même par les tokens.
- **Contenu utilisateur** (couleurs et polices de captions, presets vidéo, rendus Remotion/FFmpeg) : ce sont des données, pas de l'UI.
- **Logos tiers** (Telegram, Google Drive, partenaires) : couleurs de leur marque.

---

## 5. Checklist avant de livrer un écran

- [ ] Aucun `#hex`, `rgb()`, `indigo-*`, `gray-*` dans les classes ou le style inline.
- [ ] Boutons = `<Button>` ; au plus **un** `special` à l'écran ; une seule action `primary` par zone.
- [ ] Étiquettes = `<Badge>`, jamais cliquables.
- [ ] Blocs = `<Card>` (ou `rounded-card border-line shadow-1`), aucun angle droit.
- [ ] Tailles de texte de l'échelle (`text-xs` → `text-4xl`), graisses 400–700.
- [ ] Vérifié en clair ET en sombre (dashboard), desktop ET mobile.
