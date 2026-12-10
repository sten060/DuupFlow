# Branding DuupFlow — thème clair « Lunera »

Source de vérité du chrome partagé (nav, footer, tokens, smooth-scroll) :
**`src/components/landing/shell.tsx`**. La landing, le blog et la page contact
(`demo-request`) l'importent — un seul endroit à modifier.

> ⚠️ **Couleurs, police, tailles, arrondis, boutons, badges, cartes : voir
> [`docs/design-system.md`](../../../docs/design-system.md)** (refonte déc. 2026).
> Les constantes de `shell.tsx` (`BLUE`, `INK`, `GRAY`, `CTA_GRAD`…) pointent
> désormais vers les tokens `var(--ds-…)` ; pour du nouveau code, utiliser
> directement les classes (`text-ink`, `bg-primary`…) et `@/components/ui`.

- Police : **General Sans** partout (graisses 400–700).
- Titres de section : `text-3xl font-semibold text-ink` (`SECTION_TITLE`).

## Composants partagés (`shell.tsx`)

- **`NavPill`** — nav fixe en pilule blanche (ring + ombre). Large au chargement,
  se réduit au 1er scroll. Logo infini + DuupFlow, liens (Fonctionnalités `/#features`,
  Blog, FAQ `/#faq`, Contact), icône login (`/login`) + bouton « Commencer » (`/register`, `Button primary`).
- **`Footer`** — bloc bleu + voile violet, colonnes + newsletter + réseaux + wordmark
  géant « DuupFlow » (opacité 70 %, coupé en bas).
- **`SmoothScroll`** — lerp `0.13` (désactivé sur tactile).
- **`Label`** — petite pilule de section = `<Badge variant="primary">`.

## Conventions de structure (par page)

```
<main className="lunera min-h-screen bg-canvas text-ink">
  <SmoothScroll /> <NavPill />
  <section className="px-6 pt-36 sm:pt-44 …">   ← pt pour dégager la nav fixe
     <Label>…</Label>
     <h1 className="text-4xl font-semibold tracking-tight">
     …
  </section>
  <Footer />
</main>
```

- Cartes : `rounded-[28px]`, `ring-1 ring-black/[0.06]`, ombre douce
  `shadow-[0_18px_48px_rgba(20,40,90,0.10)]`.
- Boutons : pilule dégradé (`CTA_GRAD`) pour le primaire, pilule blanche + ring pour le secondaire.
- Flèche `→` sur les CTA, icône ✦/flèche possible.
- Grille « blueprint » (Features→Intégrations) : lignes `rgba(99,102,241,0.07)`,
  mailles `130px`, masque radial de fondu.

## Où est quoi (landing `/`)

| Section | Fichier |
| --- | --- |
| Hero, démo, témoignages, FAQ, CTA final | `src/app/[locale]/page.tsx` |
| Sections Duplication + Éditeur IA (texte + animation) | `FeatureSections.tsx` (données `FEATURE_SECTIONS`) |
| Animations de ces deux sections | `featureMockups.tsx` (`DuplicationMockup`, `AiEditorMockup`) |
| « Tous les modules, inclus » (onglets animés) + « Pour les agences » | `Bento.tsx` (`ModulesBento`, `AgencyBento`) |
| Scènes animées des cartes Agences | `AgencyScenes.tsx` |
| Nav, footer, tokens, `GradText`, `Label` | `shell.tsx` |
| Lecture paresseuse des vidéos | `videoShowcase.ts` |

Médias de la landing dans `public/` : `dup-demo*` (duplication), `ae-*` (Éditeur
IA), `variation-*` (Variation IA), `creators/` (photos de profil, modèles IA),
`mock-*` / `variant-thumb.jpg` (aperçus des modules), `google-drive.svg`.

## Animations (dans `globals.css`)

`lunera-shine` (texte dégradé animé), `lunera-wave-x` (vague), `lunera-blob-*`
(halos), `lunera-float-*` (icônes réseaux flottantes). Préfixes des animations
de section : `duup-dp-*` (duplication), `duup-ae-*` (Éditeur IA), `md-*` (aperçus
des modules), `ag-*` (cartes Agences), `lp-liquid-*` (CTA final), `bento-*`
(cartes en verre). Toutes coupées en `prefers-reduced-motion`.

## Layout

Les pages Lunera (`/`, `/blog`, `/docs`, `/demo-request`) masquent le Header marketing
global et le fond sombre via `ClientLayout` (`isLunera`).
