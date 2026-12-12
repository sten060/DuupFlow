// src/lib/ai-editor/font-catalog.ts
//
// ── CATALOGUE DE POLICES (manifeste, source unique de vérité) ────────────────
// Une seule table lue par TOUT le monde : le moteur de rendu (render.ts), le
// schéma exposé à Claude (mcp-tools.ts) et la classification de la référence
// (gemini.ts). Ajouter une police = AJOUTER UNE LIGNE ICI, rien d'autre.
//
// `family` = le nom de famille RÉEL du fichier (table `name` du .ttf), c'est
// lui que fontconfig résout. `dir` = le dossier Google Fonts d'origine dans
// fonts/ ; `npm run fonts:install` copie les fichiers correspondants dans
// public/fonts/ (variable si dispo, sinon toutes les graisses statiques).
//
// `desc` sert à DEUX endroits : la description du champ `font` pour Claude, et
// le prompt de classification de la réf. Une seule formulation, pas de dérive.

export const FONT_CATALOG = {
  sans:      { family: "Inter",            dir: "Inter",            desc: "néo-grotesque neutre et moderne (défaut) — le sans-serif par défaut du short-form", group: "sans", core: true },
  geometric: { family: "Poppins",          dir: "Poppins",          desc: "linéale géométrique, lettres très rondes (o parfaitement circulaires)", group: "sans", core: true },
  grotesk:   { family: "Montserrat",       dir: "Montserrat",       desc: "grotesque urbaine large, un peu plus douce qu'Inter", group: "sans", core: true },
  heavy:     { family: "Anton",            dir: "Anton",            desc: "TRÈS grasse et condensée, gros titres qui remplissent la largeur", group: "display", core: true },
  condensed: { family: "Bebas Neue",       dir: "Bebas_Neue",       desc: "étroite tout en capitales, style affiche/sport", group: "display", core: true },
  black:     { family: "Archivo Black",    dir: "Archivo_Black",    desc: "massive et large, extrêmement grasse mais PAS condensée", group: "display", core: true },
  rounded:   { family: "Fredoka",          dir: "Fredoka",          desc: "arrondie et amicale, style TikTok/CapCut", group: "display", core: true },
  script:    { family: "Caveat",           dir: "Caveat",           desc: "manuscrite fluide, à la main", group: "script", core: true },
  marker:    { family: "Permanent Marker", dir: "Permanent_Marker", desc: "feutre épais, tracé irrégulier d'annotation", group: "script", core: true },
  serif:     { family: "Playfair Display", dir: "Playfair_Display", desc: "à empattements élégante, forts contrastes (mode, luxe)", group: "serif", core: true },
  display:   { family: "Bungee",           dir: "Bungee",           desc: "fantaisie massive à empattements carrés (ATTENTION : rend TOUJOURS en majuscules)", group: "display", core: true },
  // ── Ajouts Fast Edit (déc. 2026) : polices populaires des reels. `core`
  //    absent = PAS proposées à l'analyse de référence (Gemini), qui garde
  //    son catalogue d'origine ; disponibles partout ailleurs (éditeurs, MCP).
  roboto:    { family: "Roboto",           dir: "Roboto",           desc: "sans-serif Android, neutre et très lisible", group: "sans" },
  lato:      { family: "Lato",             dir: "Lato",             desc: "humaniste douce, chaleureuse", group: "sans" },
  raleway:   { family: "Raleway",          dir: "Raleway",          desc: "élégante et fine, géométrique", group: "sans" },
  nunito:    { family: "Nunito",           dir: "Nunito",           desc: "arrondie et lisible, terminaisons douces", group: "sans" },
  rubik:     { family: "Rubik",            dir: "Rubik",            desc: "légèrement arrondie, moderne, très utilisée en reels", group: "sans" },
  dmsans:    { family: "DM Sans",          dir: "DM_Sans",          desc: "géométrique compacte, style startup", group: "sans" },
  figtree:   { family: "Figtree",          dir: "Figtree",          desc: "géométrique nette — proche de Proxima Nova", group: "sans" },
  spartan:   { family: "League Spartan",   dir: "League_Spartan",   desc: "géométrique grasse, très impactante en gras", group: "sans" },
  kanit:     { family: "Kanit",            dir: "Kanit",            desc: "carrée et dynamique, typée sport/tech", group: "sans" },
  oswald:    { family: "Oswald",           dir: "Oswald",           desc: "condensée de titrage, style affiche", group: "display" },
  lilita:    { family: "Lilita One",       dir: "Lilita_One",       desc: "grasse et ronde, typique des captions TikTok", group: "display" },
  luckiest:  { family: "Luckiest Guy",     dir: "Luckiest_Guy",     desc: "cartoon très grasse, style meme/YouTube", group: "display" },
  bangers:   { family: "Bangers",          dir: "Bangers",          desc: "bande dessinée, capitales inclinées", group: "display" },
  titan:     { family: "Titan One",        dir: "Titan_One",        desc: "ultra-grasse arrondie, effet sticker", group: "display" },
  righteous: { family: "Righteous",        dir: "Righteous",        desc: "rétro arrondie, années 70", group: "display" },
  dancing:   { family: "Dancing Script",   dir: "Dancing_Script",   desc: "manuscrite liée, élégante", group: "script" },
  pacifico:  { family: "Pacifico",         dir: "Pacifico",         desc: "script surf rétro, très ronde", group: "script" },
  satisfy:   { family: "Satisfy",          dir: "Satisfy",          desc: "script pinceau fluide", group: "script" },
  indie:     { family: "Indie Flower",     dir: "Indie_Flower",     desc: "écriture à la main naturelle, carnet", group: "script" },
  dmserif:   { family: "DM Serif Display", dir: "DM_Serif_Display", desc: "serif de titrage contrastée, éditoriale", group: "serif" },
} as const;

/** Familles d'affichage (groupes du sélecteur de police). */
export const FONT_GROUPS = ["sans", "display", "script", "serif"] as const;
export type FontGroup = (typeof FONT_GROUPS)[number];

/** Clé de police utilisable dans un plan de montage. */
export type CaptionFont = keyof typeof FONT_CATALOG;

/** Liste des clés — sert d'énumération aux schémas (MCP, Gemini). */
export const CAPTION_FONTS = Object.keys(FONT_CATALOG) as CaptionFont[];

/** Clé → nom de famille réel (ce que fontconfig résout). */
export const FONT_FAMILY: Record<CaptionFont, string> = Object.fromEntries(
  CAPTION_FONTS.map((k) => [k, FONT_CATALOG[k].family]),
) as Record<CaptionFont, string>;

/** Anciennes clés → nouvelles. Les plans déjà enregistrés (variantes du user)
 *  contiennent « impact » : sans alias, ils retomberaient silencieusement sur
 *  la police par défaut et le rendu changerait sans prévenir. */
const FONT_ALIASES: Record<string, CaptionFont> = { impact: "heavy" };

/** Résout une clé de police (avec alias) — null si inconnue. */
export function resolveFontKey(k: unknown): CaptionFont | null {
  const s = String(k ?? "");
  if (s in FONT_CATALOG) return s as CaptionFont;
  return FONT_ALIASES[s] ?? null;
}

/** Une ligne « clé (Famille) : description » par police — pour les prompts et
 *  les descriptions d'outil, générée depuis le manifeste (jamais recopiée). */
export function fontCatalogLines(): string {
  return CAPTION_FONTS.map((k) => `${k} (${FONT_CATALOG[k].family}) = ${FONT_CATALOG[k].desc}`).join(" ; ");
}

/** Catalogue d'ORIGINE (11 polices) — le seul proposé à l'analyse de
 *  référence : y ajouter des polices changerait la classification des réfs. */
export const REF_FONTS = CAPTION_FONTS.filter((k) => "core" in FONT_CATALOG[k]) as CaptionFont[];
export function refFontCatalogLines(): string {
  return REF_FONTS.map((k) => `${k} (${FONT_CATALOG[k].family}) = ${FONT_CATALOG[k].desc}`).join(" ; ");
}
