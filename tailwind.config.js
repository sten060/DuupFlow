// tailwind.config.js — DuupFlow design system
// ─────────────────────────────────────────────────────────────────────────
// Ce fichier REMPLACE (et n'étend pas) les palettes, arrondis, ombres, tailles
// et graisses par défaut de Tailwind : seules les valeurs du design system
// existent. Une classe hors système (ex. bg-indigo-500, rounded-3xl brut,
// font-extrabold) ne génère donc aucun style — c'est voulu.
//
// Valeurs : src/styles/tokens.css   ·   Doc : docs/design-system.md
// ─────────────────────────────────────────────────────────────────────────

/** Couleur branchée sur un token RGB → accepte les opacités (bg-primary/10). */
const token = (name) => `rgb(var(--ds-${name}-rgb) / <alpha-value>)`;

const config = {
  content: [
    "./src/app/**/*.{ts,tsx,mdx}",
    "./src/components/**/*.{ts,tsx,mdx}",
    "./src/lib/**/*.{ts,tsx,mdx}",
  ],
  theme: {
    // ── Couleurs : palette fixe ──────────────────────────────────────────
    colors: {
      transparent: "transparent",
      current: "currentColor",
      inherit: "inherit",
      // Blanc / noir purs : texte sur fond coloré, voiles de modale, overlays vidéo.
      white: "#ffffff",
      black: "#000000",
      // Neutres
      canvas: token("bg"),
      subtle: token("subtle"),
      surface: token("surface"),
      line: { DEFAULT: token("line"), strong: token("line-strong") },
      ink: { DEFAULT: token("ink"), muted: token("ink-muted") },
      // Marque
      primary: { DEFAULT: token("primary"), hover: token("primary-hover") },
      accent: token("accent"),
      // États
      success: token("success"),
      warning: token("warning"),
      danger: token("danger"),
    },
    // ── Arrondis : field 8 · control 12 · card 16 · pill ─────────────────
    // Les alias Tailwind historiques sont rabattus sur l'échelle.
    borderRadius: {
      none: "0",
      sm: "var(--ds-radius-field)",
      DEFAULT: "var(--ds-radius-field)",
      md: "var(--ds-radius-field)",
      lg: "var(--ds-radius-control)",
      xl: "var(--ds-radius-control)",
      "2xl": "var(--ds-radius-card)",
      "3xl": "var(--ds-radius-card)",
      field: "var(--ds-radius-field)",
      control: "var(--ds-radius-control)",
      card: "var(--ds-radius-card)",
      full: "var(--ds-radius-pill)",
      pill: "var(--ds-radius-pill)",
    },
    // ── Ombres : 2 niveaux ───────────────────────────────────────────────
    boxShadow: {
      none: "none",
      sm: "var(--ds-shadow-1)",
      DEFAULT: "var(--ds-shadow-1)",
      md: "var(--ds-shadow-1)",
      lg: "var(--ds-shadow-2)",
      xl: "var(--ds-shadow-2)",
      "2xl": "var(--ds-shadow-2)",
      1: "var(--ds-shadow-1)",
      2: "var(--ds-shadow-2)",
    },
    // ── Typo : une famille, 4 graisses, 8 tailles ───────────────────────
    fontFamily: {
      sans: "var(--ds-font)",
      mono: "var(--ds-font-mono)",
    },
    fontWeight: {
      normal: "400",
      medium: "500",
      semibold: "600",
      bold: "700",
    },
    fontSize: {
      xs: ["12px", { lineHeight: "16px" }],   // légendes, pastilles
      sm: ["14px", { lineHeight: "20px" }],   // texte d'interface, boutons
      base: ["16px", { lineHeight: "24px" }], // texte courant
      lg: ["18px", { lineHeight: "28px" }],   // chapô, intro de section
      xl: ["20px", { lineHeight: "28px" }],   // titre de carte (H4)
      "2xl": ["24px", { lineHeight: "32px" }], // H3
      "3xl": ["clamp(28px, 3.4vw, 40px)", { lineHeight: "1.15", letterSpacing: "-0.02em" }], // H2
      "4xl": ["clamp(36px, 5.2vw, 60px)", { lineHeight: "1.05", letterSpacing: "-0.03em" }], // H1
      "5xl": ["clamp(44px, 7vw, 88px)", { lineHeight: "1.02", letterSpacing: "-0.035em" }], // titre du hero de la landing UNIQUEMENT
    },
    extend: {
      backgroundImage: {
        "brand-gradient": "var(--ds-gradient)",
      },
      keyframes: {
        progress: {
          "0%": { marginLeft: "-40%", width: "40%" },
          "50%": { marginLeft: "30%", width: "60%" },
          "100%": { marginLeft: "100%", width: "40%" },
        },
      },
      animation: {
        progress: "progress 1.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
