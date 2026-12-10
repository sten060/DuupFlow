// SOURCE UNIQUE des partenaires DuupFlow — une entrée par partenaire.
//
// Utilisé par :
//   - la section partenaires de la landing (components/landing/PartnersSection.tsx)
//   - la page /partners (grille de cartes : logo, nom, une ligne, article, site)
//   - les articles « [Partenaire] x DuupFlow » du blog (champ `article`)
//
// Ajouter un partenaire :
//   1. une entrée ici ;
//   2. ses logos dans /public/partner-logos (pas /public/partners, que le
//      middleware traite comme une page) ;
//   3. optionnel : un article blog/<slug>/page.tsx + `article` ci-dessous,
//      + l'entrée dans blog/page.tsx (ARTICLES) et sitemap.ts.
//
// Règle : n'inventer AUCUNE info sur un partenaire. Ce qui n'est pas
// confirmé n'est pas publié (pas de placeholder « à compléter » en ligne).

type Bilingual = { fr: string; en: string };

export type Partner = {
  key: string;
  name: string;
  /** Logo (fond clair). */
  logo: string;
  /** Pictogramme seul, affiché en filigrane sur la carte de la landing. */
  mark: string;
  /** Phrase courte (carte de la page /partners). */
  blurb: Bilingual;
  /** Texte long (carte de la landing). */
  pitch: Bilingual;
  cta: Bilingual;
  /** Page dédiée chez nous (ex. /partners/dropp). Sans page dédiée, la carte pointe vers `url`. */
  href?: string;
  /** Site du partenaire (lien de la carte de la landing). */
  url: string;
  /** Catégorie courte affichée sur la carte de /partners (ex. « Monétisation »). */
  category: Bilingual;
  /** Article « [Partenaire] x DuupFlow » du blog (même slug FR et EN). */
  article?: { slug: string };
  /** false = absent de la section « Ils nous font confiance » de la landing
   *  (reste sur /partners et dans son article). Défaut : affiché. */
  onLanding?: boolean;
  /** Points forts affichés sous la carte de la landing (4 idéalement). */
  highlights: { icon: HighlightIcon; title: Bilingual; desc: Bilingual }[];
};

export type HighlightIcon = "link" | "wallet" | "bot" | "users" | "calendar";

export const PARTNERS: Partner[] = [
  {
    key: "dropp",
    name: "Dropp",
    logo: "/partner-logos/dropp.svg",
    mark: "/partner-logos/dropp-mark.svg",
    blurb: {
      en: "Sell directly on Telegram, without your fans ever leaving the chat.",
      fr: "Encaisse tes ventes directement sur Telegram, sans faire quitter la conversation au fan.",
    },
    pitch: {
      en: "Sell directly on Telegram, without your fans ever leaving the chat. Paid content, paid chats and multi-creator management in one place.",
      fr: "Encaisse tes ventes directement sur Telegram, sans faire quitter la conversation au fan. Contenus payants, chats payants et gestion multi-créatrices au même endroit.",
    },
    cta: { en: "Discover Dropp", fr: "Découvrir Dropp" },
    href: "/partners/dropp",
    url: "https://dropp.fans",
    category: { en: "Monetization · OFM agencies", fr: "Monétisation · agences OFM" },
    article: { slug: "dropp-x-duupflow" },
    // Repris des arguments de dropp.fans (fonctionnalités + FAQ tarifs).
    highlights: [
      {
        icon: "link",
        title: { en: "Instant payment links", fr: "Liens de paiement" },
        desc: {
          en: "Set a price, share the link on Telegram or any messaging app. Paid instantly.",
          fr: "Fixe ton prix, partage le lien sur Telegram ou n'importe quelle messagerie. Paiement instantané.",
        },
      },
      {
        icon: "wallet",
        title: { en: "Zero upfront cost", fr: "Zéro coût de départ" },
        desc: {
          en: "No subscription, no setup fee. A small commission on successful sales only.",
          fr: "Ni abonnement ni frais d'installation. Une petite commission sur les ventes réussies uniquement.",
        },
      },
      {
        icon: "bot",
        title: { en: "CRM & AI chatbot", fr: "CRM & chatbot IA" },
        desc: {
          en: "A full CRM with an AI chatbot, scripts and all your fan data.",
          fr: "Un CRM complet avec chatbot IA, scripts et toutes les données de tes fans.",
        },
      },
      {
        icon: "users",
        title: { en: "Multi-creator management", fr: "Gestion multi-créatrices" },
        desc: {
          en: "Every creator and her revenue analytics in a single dashboard.",
          fr: "Toutes tes créatrices et l'analytique de leurs revenus dans un seul tableau de bord.",
        },
      },
    ],
  },
  {
    key: "fancrm",
    name: "FanCRM",
    logo: "/partner-logos/fancrm.svg",
    mark: "/partner-logos/fancrm-mark.svg",
    blurb: {
      en: "The CRM for creator agencies: an AI chatbot answers every DM, no chatters needed.",
      fr: "Le CRM des agences de créateurs : un chatbot IA répond à tous tes DM, sans chatteurs.",
    },
    pitch: {
      en: "The all-in-one CRM for creator agencies. An AI chatbot answers every DM, while recruiting, scheduling and contracts run from a single tool.",
      fr: "Le CRM tout-en-un des agences de créateurs. Un chatbot IA répond à tous tes DM, et le recrutement, la planification et les contrats tiennent dans un seul outil.",
    },
    cta: { en: "Discover FanCRM", fr: "Découvrir FanCRM" },
    url: "https://www.getfancrm.com/r/4cbda5e6",
    category: { en: "CRM · creator agencies", fr: "CRM · agences de créateurs" },
    article: { slug: "fancrm-x-duupflow" },
    // Repris des arguments de getfancrm.com (hero + fonctionnalités).
    highlights: [
      {
        icon: "bot",
        title: { en: "AI chatbot on your DMs", fr: "Chatbot IA sur tes DM" },
        desc: {
          en: "Replies to fans on Instagram, Telegram, WhatsApp and Messenger, then sends them to your platforms.",
          fr: "Répond aux fans sur Instagram, Telegram, WhatsApp et Messenger, puis les redirige vers tes plateformes.",
        },
      },
      {
        icon: "users",
        title: { en: "AI recruiting", fr: "Recrutement par IA" },
        desc: {
          en: "The AI answers prospective creators, books calls and moves them through your pipeline.",
          fr: "L'IA répond aux créatrices intéressées, cale les appels et les fait avancer dans ton pipeline.",
        },
      },
      {
        icon: "calendar",
        title: { en: "Unlimited scheduling", fr: "Planification illimitée" },
        desc: {
          en: "Plan posts on Instagram, TikTok, Threads, Facebook and Telegram, on every plan.",
          fr: "Programme tes posts sur Instagram, TikTok, Threads, Facebook et Telegram, sur toutes les offres.",
        },
      },
      {
        icon: "link",
        title: { en: "Link pages & contracts", fr: "Pages de liens & contrats" },
        desc: {
          en: "Link pages with stats and payments, plus contracts and payslips in a few clicks.",
          fr: "Pages de liens avec stats et paiements, contrats et fiches de paie en quelques clics.",
        },
      },
    ],
  },
  {
    key: "desirely",
    name: "Desirely",
    logo: "/partner-logos/desirely.svg",
    mark: "/partner-logos/desirely-mark.svg",
    blurb: {
      en: "The AI chatter that talks to your fans 24/7: it replies, follows up and sells.",
      fr: "L'IA de chatting qui parle à tes fans 24h/24 : elle répond, relance et vend.",
    },
    pitch: {
      en: "An AI chatter built for OFM agencies and creators. It replies, follows up and sells to every fan, day and night, on OnlyFans, MYM, Reveal and Uncove, in each creator's own tone.",
      fr: "Une IA de chatting conçue pour les agences OFM et les modèles. Elle répond, relance et vend à chaque fan, jour et nuit, sur OnlyFans, MYM, Reveal et Uncove, avec le ton de chaque modèle.",
    },
    cta: { en: "Discover Desirely", fr: "Découvrir Desirely" },
    url: "https://www.desirely.co/?ref=dpflw",
    onLanding: false, // décision Sten 10/12 : pas sur la LP
    category: { en: "AI chatting · OFM agencies", fr: "IA de chatting · agences OFM" },
    article: { slug: "desirely-x-duupflow" },
    // Repris de desirely.co (hero, fonctionnalités, FAQ officielle) le 2026-12-10.
    highlights: [
      {
        icon: "bot",
        title: { en: "Chatting 24/7", fr: "Chatting 24h/24" },
        desc: {
          en: "Discovery, follow-ups, PPV sales and price negotiation, with no limit on conversations.",
          fr: "Discovery, relances, vente de PPV et négociation des prix, en conversations illimitées.",
        },
      },
      {
        icon: "users",
        title: { en: "One AI per creator", fr: "Une IA par modèle" },
        desc: {
          en: "Learns each creator's tone, vocabulary and limits for natural conversations.",
          fr: "Apprend le ton, le vocabulaire et les limites de chaque modèle pour des échanges naturels.",
        },
      },
      {
        icon: "link",
        title: { en: "4 platforms", fr: "4 plateformes" },
        desc: {
          en: "OnlyFans, MYM, Reveal and Uncove, connected in a few minutes.",
          fr: "OnlyFans, MYM, Reveal et Uncove, connectées en quelques minutes.",
        },
      },
      {
        icon: "wallet",
        title: { en: "Free plan at €0", fr: "Plan Free à 0 €" },
        desc: {
          en: "No subscription or card: a commission on AI-made sales only.",
          fr: "Sans abonnement ni carte : une commission sur les ventes faites par l'IA uniquement.",
        },
      },
    ],
  },
];

export const PARTNER_BADGE: Bilingual = { en: "Official partner", fr: "Partenaire officiel" };
