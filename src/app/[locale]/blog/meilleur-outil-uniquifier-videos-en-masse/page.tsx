// Comparatif « bulk video uniquifier » (FR + EN indexés).
// Le dossier porte le slug FR ; l'adresse EN est traduite dans routes.ts
// (/blog/best-bulk-video-uniquifier).
//
// ⚠️ Infos concurrents : vérifiées sur le site officiel de chaque outil le
// 30/11/2026 (metaghost.io, reeep.it, duplyfi.com, uniqvid.com,
// videouniquebooster.com). Ce qui n'y est pas publié = « — ». Ne rien ajouter
// sans le revérifier sur leur site.

import type { Metadata } from "next";
import { publicPath } from "@/lib/i18n/routes";
import GuideArticle, { a, guideMetadata, type GuideCopy, type Lang } from "../_components/GuideArticle";

const SLUG = "meilleur-outil-uniquifier-videos-en-masse";
const PUBLISHED_AT = "2026-11-30";
const CANONICAL: Record<Lang, string> = {
  fr: publicPath("fr", `/blog/${SLUG}`),
  en: publicPath("en", `/blog/${SLUG}`),
};
const CTA_HREF = "/register?utm_source=blog&utm_medium=organic&utm_campaign=bulk_uniquifier";

const L = (lang: Lang) => ({
  metaghost: publicPath(lang, "/metaghost-alternative"),
  reeep: publicPath(lang, "/reeep-alternative"),
  captions: publicPath(lang, "/docs/textes-video"),
  start: publicPath(lang, "/docs/premiers-pas"),
  trial: publicPath(lang, "/blog/reels-d-essai-variantes-en-masse"),
  ofm: publicPath(lang, "/blog/agence-onlyfans-reels-instagram-plusieurs-comptes"),
});
const IG_HELP = "https://help.instagram.com/1013292530224018/";

const en = (): GuideCopy => {
  const l = L("en");
  return {
    title: "Best Bulk Video Uniquifier for Social Media Accounts (2026)",
    description:
      "6 bulk video uniquifiers compared: DuupFlow, MetaGhost, Reeep, Duplyfi, UniqVid and Video Unique Booster. Features, prices and who each one is for.",
    h1: "The best bulk video uniquifiers in 2026, compared",
    crumb: "Bulk video uniquifiers",
    tag: "Comparison",
    reading: 8,
    sections: [
      { id: "detection", label: "How platforms spot duplicates" },
      { id: "comparison", label: "The 6 tools compared" },
      { id: "tools", label: "Each tool in short" },
      { id: "choose", label: "How to choose" },
      { id: "faq", label: "FAQ" },
    ],
    body: [
      { t: "lead", html: "<strong>Short answer:</strong> a bulk video uniquifier turns one video into many copies that platforms treat as new uploads, so you can post the same content on several accounts without it being matched as a duplicate. A good one changes both the file (metadata, encoding, hash) and, when you need it, what people actually see. For volume with visible variations (captions, subtitles, AI versions) and a team, pick <strong>DuupFlow</strong>. For a free one-off test, <strong>UniqVid</strong>. If you want a tool that also publishes Instagram trial reels for you, <strong>Reeep</strong>." },
      { t: "p", html: "Full disclosure: this comparison is published by DuupFlow. Every competitor fact below comes from the tool's official website, checked in November 2026. When a site doesn't state something, the table says \"—\" instead of guessing." },

      { t: "h2", id: "detection", html: "How platforms spot duplicate videos" },
      { t: "p", html: "Instagram, TikTok and YouTube compare uploads on two levels:" },
      { t: "ul", items: [
        "<strong>The file.</strong> Its hash, its metadata (date, device, encoder) and its encoding settings. Upload the exact same file twice and it's matched instantly.",
        "<strong>What the video looks like.</strong> The frames and the audio. A new file with the same picture can still be recognized as the same content.",
      ] },
      { t: "p", html: `Instagram says it plainly in its ${a(IG_HELP, "help page on trial reels", true)}: a reel may get limited reach if Instagram detects you've already shared the same content.` },
      { t: "p", html: "So a good uniquifier handles both levels. It makes every file new, and it can make copies look different when you need posts that don't feel like reposts. Changing only the metadata is the lightest option: you get a new file, but the picture stays identical." },

      { t: "h2", id: "comparison", html: "The 6 tools compared" },
      { t: "table",
        head: ["Tool", "Bulk processing", "File changes (metadata, hash)", "Visual variation", "Entry price", "Best for"],
        highlight: 0,
        rows: [
          ["DuupFlow", "Up to 40 videos per batch, copies per video set freely", "New metadata, re-encoding, invisible pixel noise (unique hash), audio", "Motion, colour, flip, mirror, watermark; captions and subtitles that change on every copy (Pro plan); up to 50 AI versions per video", "€39/month (Solo, 300 videos a month)", "Agencies, clippers, UGC teams; web app"],
          ["MetaGhost", "Batch import, 100 versions in one click", "Metadata rewriting, iPhone metadata profiles", "Pixel, geometric, timing and audio changes; AI subtitles (credits)", "$99/month (Pro, 2 seats)", "Teams that want a desktop app (Mac, Windows)"],
          ["Reeep", "Up to 10 variants per batch, 300 per month", "—", "3 transformation levels, spread automatically", "€23.99/month, no free trial", "Instagram creators who want trial reels published for them"],
          ["Duplyfi", "Up to 999 copies per video per run", "Metadata stripped, random file names", "23 video effects (colour, zoom, flip, pixel shift, watermark…) and 15 audio effects", "$49.99/month, 3-day free trial", "Local processing on a desktop app (Windows, macOS, Linux)"],
          ["UniqVid", "One video per run, 1 to 50 copies", "New MP4 without the source tags", "Small colour, crop, zoom, texture and speed changes", "Free, no account", "Quick free tests in the browser"],
          ["Video Unique Booster", "Thousands of videos imported, 100 at a time in its cloud", "New metadata for every copy", "Video effects, randomly placed watermark, unique text per copy (spintax)", "€39/week or €99/month; trial with 10 videos a day", "High-volume campaigns on Windows"],
        ],
        note: "Prices and features checked on each tool's official website in November 2026. \"—\" = not stated on the official site.",
      },
      { t: "callout", n: 0 },

      { t: "h2", id: "tools", html: "Each tool in short" },
      { t: "h3", html: "1. DuupFlow" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> both levels in one place. Invisible changes to the file (metadata, technical settings like bitrate and GOP, invisible pixel noise, audio) and visible ones (motion, colour, flip, mirror, watermark). Three intensities (Light, Balanced, Strong) set everything for you.",
        `<strong>Copies that look different:</strong> add a caption and automatic subtitles (karaoke, word by word, TikTok banner, classic), turn on \"Vary on every copy\", and each copy gets a different mix of fonts, backgrounds and colours. See the ${a(l.captions, "captions and subtitles guide")}. AI Duplication goes further, with up to 50 visibly different versions of one video.`,
        "<strong>For teams:</strong> a web app with nothing to install, templates that save all your settings, creator workspaces with VA roles, and Google Drive export.",
        "<strong>Limits:</strong> it doesn't publish. You download the copies or send them to Google Drive, then post them yourself. Captions and subtitles are on the Pro (€99/month) and Agency plans. Videos are processed online, so you upload them.",
        "<strong>Best for:</strong> agencies, clippers and UGC teams that produce every week.",
      ] },
      { t: "h3", html: "2. MetaGhost" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> metadata rewriting with iPhone profiles, visual and audio changes, optional adversarial AI, batch processing. Extra tools are bundled: Short Maker, AI subtitles, a template cloner, a downloader.",
        "<strong>Limits:</strong> plans start at $99/month, and AI tools run on credits.",
        `<strong>Best for:</strong> teams that prefer a desktop app. Full comparison: ${a(l.metaghost, "DuupFlow vs MetaGhost")}.`,
      ] },
      { t: "h3", html: "3. Reeep" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> built around Instagram trial reels. It creates up to 10 variants per batch, publishes the ones you confirm through the official Instagram API (up to 10 posts in 24 hours), then tracks their stats.",
        "<strong>Limits:</strong> publishing is Instagram only, 300 variants per billing period, videos up to 180 seconds, no free trial. File-level changes aren't described on the site.",
        `<strong>Best for:</strong> a creator testing trial reels on one Instagram account. Full comparison: ${a(l.reeep, "DuupFlow vs Reeep")}.`,
      ] },
      { t: "h3", html: "4. Duplyfi" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> 51 video, audio and image effects, up to 999 copies per video, and everything runs on your own machine (Windows, macOS, Linux). Free trial of 3 days, 7 on the Agency plan.",
        "<strong>Limits:</strong> a desktop app with a device-bound licence, so speed depends on your computer. No captions or subtitles are listed.",
        "<strong>Best for:</strong> operators who want local processing and don't need on-screen text.",
      ] },
      { t: "h3", html: "5. UniqVid" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> free, no account, runs in the browser without uploading your file. It also has small tools: metadata removal, hash changer, similarity checker.",
        "<strong>Limits:</strong> one video per run, light changes only, no captions, templates or team features.",
        "<strong>Best for:</strong> testing the idea before paying for anything.",
      ] },
      { t: "h3", html: "6. Video Unique Booster" },
      { t: "ul", items: [
        "<strong>Strengths:</strong> made for volume. It imports thousands of videos, changes many video and audio parameters per file, processes in its cloud, checks similarity with AI, places watermarks at random and writes unique text with spintax.",
        "<strong>Limits:</strong> Windows only. Licences start at €39 a week (€99 a month), and the trial is capped at 10 videos a day.",
        "<strong>Best for:</strong> large ad or traffic campaigns run from a Windows machine.",
      ] },

      { t: "h2", id: "choose", html: "How to choose for your use case" },
      { t: "h3", html: "OFM agency" },
      { t: "p", html: `You post the same model's content on many accounts, with VAs doing the posting. You need volume, a different look per account, access for the whole team, and files delivered where VAs work. That's DuupFlow on the Pro or Agency plan (captions, subtitles, workspaces, Google Drive). The full workflow is in ${a(l.ofm, "how OFM agencies scale reels across accounts")}.` },
      { t: "h3", html: "Clipper" },
      { t: "p", html: "You cut many clips a day for TikTok, Reels and Shorts. You need batches and subtitles, fast. DuupFlow handles 40 videos per batch with automatic subtitles. If you only need file-level changes on a tight budget, Duplyfi or UniqVid can be enough." },
      { t: "h3", html: "UGC agency" },
      { t: "p", html: `One creative has to run on many brand or ad accounts, and you want to test hooks. You need versions that clearly look different. DuupFlow's AI Duplication makes up to 50 per video, and captions vary on every copy. To test them on Instagram without touching your followers' feed, see ${a(l.trial, "how to create trial reels variations at scale")}.` },
      { t: "p", html: `Only post on one Instagram account and want publishing automated? Reeep is built for that. New to DuupFlow? The ${a(l.start, "getting started guide")} walks you through your first batch.` },
    ],
    faq: [
      { q: "What is a bulk video uniquifier?", a: "A tool that turns one or many videos into copies that platforms treat as new uploads. It changes the file (metadata, encoding, hash) and, depending on the tool, what the video looks like, so the same content can be posted on several accounts." },
      { q: "Is changing the metadata enough to make a video unique?", a: "Not on its own. Metadata gives you a new file, but platforms also compare the picture and the sound. A solid tool changes the file and adds visual changes when you need posts that don't look like reposts." },
      { q: "How many copies can I make from one video?", a: "It depends on the tool. In DuupFlow there's no fixed cap per video: copies count against your monthly quota (300 videos on Solo, unlimited on Pro and Agency), and AI Duplication makes up to 50 visibly different versions per video." },
      { q: "Do these tools post the videos for me?", a: "DuupFlow doesn't: it creates the copies, and you download them or send them to Google Drive before posting. Among the six tools here, Reeep is the one built to publish: it posts trial reels to Instagram through the official API." },
      { q: "Is there a free bulk video uniquifier?", a: "UniqVid is free, but it handles one video per run. Video Unique Booster has a free trial (10 videos a day) and Duplyfi a 3-day trial. DuupFlow's paid plans start at €39 a month." },
    ],
    cta: [
      { title: "Need unique copies at volume?", text: "DuupFlow turns up to 40 videos per batch into unique copies, with captions and subtitles that change on every copy.", button: "Try DuupFlow" },
      { title: "One video in, dozens of unique copies out.", text: "New file, new look, ready for every account.", button: "Create your account" },
    ],
  };
};

const fr = (): GuideCopy => {
  const l = L("fr");
  return {
    title: "Meilleur outil pour rendre des vidéos uniques en masse (2026)",
    description:
      "6 outils pour rendre des vidéos uniques en masse comparés : DuupFlow, MetaGhost, Reeep, Duplyfi, UniqVid, Video Unique Booster. Prix et usages.",
    h1: "Les meilleurs outils pour rendre des vidéos uniques en masse en 2026",
    crumb: "Rendre des vidéos uniques en masse",
    tag: "Comparatif",
    reading: 8,
    sections: [
      { id: "detection", label: "Comment les plateformes repèrent les doublons" },
      { id: "comparison", label: "Les 6 outils comparés" },
      { id: "tools", label: "Chaque outil en bref" },
      { id: "choose", label: "Comment choisir" },
      { id: "faq", label: "Questions fréquentes" },
    ],
    body: [
      { t: "lead", html: "<strong>Réponse courte :</strong> un outil d'« uniquification » transforme une vidéo en plusieurs copies que les plateformes considèrent comme de nouveaux posts. Tu peux donc publier le même contenu sur plusieurs comptes sans qu'il soit repéré comme un doublon. Un bon outil change le fichier (métadonnées, encodage, hash) et, quand il le faut, ce que les gens voient. Pour du volume avec des variations visibles (textes, sous-titres, versions IA) et une équipe : <strong>DuupFlow</strong>. Pour un test gratuit et ponctuel : <strong>UniqVid</strong>. Si tu veux un outil qui publie aussi tes reels d'essai Instagram : <strong>Reeep</strong>." },
      { t: "p", html: "Pour être transparent : ce comparatif est publié par DuupFlow. Chaque info sur les concurrents vient de leur site officiel, vérifiée en novembre 2026. Quand un site ne précise pas quelque chose, le tableau affiche « — » plutôt que de deviner." },

      { t: "h2", id: "detection", html: "Comment les plateformes repèrent les vidéos en double" },
      { t: "p", html: "Instagram, TikTok et YouTube comparent les vidéos à deux niveaux :" },
      { t: "ul", items: [
        "<strong>Le fichier.</strong> Son hash, ses métadonnées (date, appareil, encodeur) et ses réglages d'encodage. Si tu publies deux fois exactement le même fichier, il est reconnu tout de suite.",
        "<strong>Ce que montre la vidéo.</strong> Les images et le son. Un nouveau fichier avec la même image peut quand même être reconnu comme le même contenu.",
      ] },
      { t: "p", html: `Instagram le dit clairement dans sa ${a(IG_HELP, "page d'aide sur les reels d'essai", true)} : un reel peut avoir une portée limitée si Instagram détecte que tu as déjà publié le même contenu.` },
      { t: "p", html: "Un bon outil traite donc les deux niveaux. Il rend chaque fichier neuf, et il sait rendre les copies visuellement différentes quand tu veux des posts qui ne ressemblent pas à des reposts. Changer seulement les métadonnées, c'est le minimum : le fichier est neuf, mais l'image reste identique." },

      { t: "h2", id: "comparison", html: "Les 6 outils comparés" },
      { t: "table",
        head: ["Outil", "Traitement en masse", "Fichier modifié (métadonnées, hash)", "Variation visuelle", "Prix d'entrée", "Pour qui"],
        highlight: 0,
        rows: [
          ["DuupFlow", "Jusqu'à 40 vidéos par lot, nombre de copies au choix", "Nouvelles métadonnées, réencodage, bruit de pixels invisible (hash unique), audio", "Mouvement, couleurs, flip, miroir, watermark ; textes et sous-titres qui changent sur chaque copie (plan Pro) ; jusqu'à 50 versions IA par vidéo", "39 €/mois (Solo, 300 vidéos par mois)", "Agences, clippers, équipes UGC ; application web"],
          ["MetaGhost", "Import par lots, 100 versions en un clic", "Réécriture des métadonnées, profils iPhone", "Changements de pixels, de géométrie, de rythme et d'audio ; sous-titres IA (crédits)", "99 $/mois (Pro, 2 places)", "Équipes qui veulent une application de bureau (Mac, Windows)"],
          ["Reeep", "Jusqu'à 10 variantes par lot, 300 par mois", "—", "3 niveaux de transformation, répartis automatiquement", "23,99 €/mois, sans essai gratuit", "Créateurs Instagram qui veulent que leurs reels d'essai soient publiés pour eux"],
          ["Duplyfi", "Jusqu'à 999 copies par vidéo et par lancement", "Métadonnées supprimées, noms de fichiers aléatoires", "23 effets vidéo (couleur, zoom, flip, décalage de pixels, watermark…) et 15 effets audio", "49,99 $/mois, essai gratuit de 3 jours", "Traitement en local sur une application de bureau (Windows, macOS, Linux)"],
          ["UniqVid", "Une vidéo par lancement, 1 à 50 copies", "Nouveau MP4 sans les tags d'origine", "Petits changements de couleur, de cadrage, de zoom, de texture et de vitesse", "Gratuit, sans compte", "Tests rapides et gratuits dans le navigateur"],
          ["Video Unique Booster", "Des milliers de vidéos importées, 100 à la fois dans son cloud", "Nouvelles métadonnées pour chaque copie", "Effets vidéo, watermark placé au hasard, texte unique par copie (spintax)", "39 €/semaine ou 99 €/mois ; essai à 10 vidéos par jour", "Grosses campagnes sur Windows"],
        ],
        note: "Prix et fonctions vérifiés sur le site officiel de chaque outil en novembre 2026. « — » = non précisé sur le site officiel.",
      },
      { t: "callout", n: 0 },

      { t: "h2", id: "tools", html: "Chaque outil en bref" },
      { t: "h3", html: "1. DuupFlow" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> les deux niveaux au même endroit. Des changements invisibles sur le fichier (métadonnées, réglages techniques comme le bitrate et le GOP, bruit de pixels invisible, audio) et des changements visibles (mouvement, couleurs, flip, miroir, watermark). Trois intensités (Léger, Équilibré, Fort) règlent tout pour toi.",
        `<strong>Des copies qui se voient différentes :</strong> ajoute un texte et des sous-titres automatiques (karaoké, mot par mot, bandeau TikTok, classique), active « Varier sur chaque copie », et chaque copie reçoit un mélange différent de polices, de fonds et de couleurs. Tout est expliqué dans le ${a(l.captions, "guide des textes et sous-titres")}. La Duplication IA va plus loin : jusqu'à 50 versions visiblement différentes d'une même vidéo.`,
        "<strong>Pour les équipes :</strong> une application web, rien à installer, des templates qui gardent tous tes réglages, des espaces par créateur avec des rôles VA, et l'export vers Google Drive.",
        "<strong>Limites :</strong> DuupFlow ne publie pas. Tu télécharges les copies ou tu les envoies sur Google Drive, puis tu les publies toi-même. Les textes et sous-titres sont réservés aux plans Pro (99 €/mois) et Agence. Les vidéos sont traitées en ligne, donc tu les envoies sur le site.",
        "<strong>Pour qui :</strong> agences, clippers et équipes UGC qui produisent chaque semaine.",
      ] },
      { t: "h3", html: "2. MetaGhost" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> réécriture des métadonnées avec des profils iPhone, changements visuels et audio, IA « adversariale » en option, traitement par lots. Des outils en plus sont inclus : Short Maker, sous-titres IA, cloneur de templates, téléchargeur.",
        "<strong>Limites :</strong> à partir de 99 $/mois, et les outils IA consomment des crédits.",
        `<strong>Pour qui :</strong> les équipes qui préfèrent une application de bureau. Comparatif complet : ${a(l.metaghost, "DuupFlow ou MetaGhost")}.`,
      ] },
      { t: "h3", html: "3. Reeep" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> pensé pour les reels d'essai Instagram. Il crée jusqu'à 10 variantes par lot, publie celles que tu confirmes via l'API officielle d'Instagram (jusqu'à 10 publications sur 24 h), puis suit leurs statistiques.",
        "<strong>Limites :</strong> publication sur Instagram uniquement, 300 variantes par période, vidéos de 180 secondes maximum, pas d'essai gratuit. Les changements sur le fichier ne sont pas décrits sur le site.",
        `<strong>Pour qui :</strong> un créateur qui teste des reels d'essai sur un seul compte Instagram. Comparatif complet : ${a(l.reeep, "DuupFlow ou Reeep")}.`,
      ] },
      { t: "h3", html: "4. Duplyfi" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> 51 effets vidéo, audio et image, jusqu'à 999 copies par vidéo, et tout tourne sur ta propre machine (Windows, macOS, Linux). Essai gratuit de 3 jours, 7 sur le plan Agency.",
        "<strong>Limites :</strong> une application de bureau avec une licence liée à l'appareil : la vitesse dépend de ton ordinateur. Pas de textes ni de sous-titres annoncés.",
        "<strong>Pour qui :</strong> ceux qui veulent un traitement en local et n'ont pas besoin de texte à l'écran.",
      ] },
      { t: "h3", html: "5. UniqVid" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> gratuit, sans compte, fonctionne dans le navigateur sans envoyer ton fichier. Propose aussi de petits outils : suppression des métadonnées, changement de hash, comparateur de similarité.",
        "<strong>Limites :</strong> une vidéo par lancement, des changements légers, pas de textes, de templates ni de fonctions d'équipe.",
        "<strong>Pour qui :</strong> tester l'idée avant de payer quoi que ce soit.",
      ] },
      { t: "h3", html: "6. Video Unique Booster" },
      { t: "ul", items: [
        "<strong>Points forts :</strong> fait pour le volume. Il importe des milliers de vidéos, change de nombreux réglages vidéo et audio par fichier, traite dans son cloud, compare la similarité avec l'IA, place les watermarks au hasard et écrit des textes uniques avec le spintax.",
        "<strong>Limites :</strong> Windows uniquement. Licence à partir de 39 € la semaine (99 € le mois), et l'essai est limité à 10 vidéos par jour.",
        "<strong>Pour qui :</strong> les grosses campagnes de pub ou de trafic lancées depuis un PC Windows.",
      ] },

      { t: "h2", id: "choose", html: "Comment choisir selon ton cas" },
      { t: "h3", html: "Agence OFM" },
      { t: "p", html: `Tu publies le contenu d'une même modèle sur beaucoup de comptes, et ce sont tes VA qui postent. Il te faut du volume, un rendu différent par compte, un accès pour toute l'équipe et des fichiers livrés là où tes VA travaillent. C'est DuupFlow en plan Pro ou Agence (textes, sous-titres, espaces de travail, Google Drive). Le workflow complet est dans ${a(l.ofm, "comment les agences OFM font grandir leurs reels sur plusieurs comptes")}.` },
      { t: "h3", html: "Clipper" },
      { t: "p", html: "Tu découpes beaucoup de clips par jour pour TikTok, Reels et Shorts. Il te faut des lots et des sous-titres, vite. DuupFlow prend 40 vidéos par lot avec des sous-titres automatiques. Si tu as seulement besoin de changer le fichier avec un petit budget, Duplyfi ou UniqVid peuvent suffire." },
      { t: "h3", html: "Agence UGC" },
      { t: "p", html: `Une même vidéo doit tourner sur plusieurs comptes de marques ou de pub, et tu veux tester des hooks. Il te faut des versions qui se voient vraiment différentes. La Duplication IA de DuupFlow en crée jusqu'à 50 par vidéo, et les textes changent sur chaque copie. Pour les tester sur Instagram sans toucher le fil de tes abonnés, lis ${a(l.trial, "comment créer des variantes de reels d'essai en masse")}.` },
      { t: "p", html: `Tu publies sur un seul compte Instagram et tu veux automatiser la publication ? Reeep est fait pour ça. Tu débutes sur DuupFlow ? Le ${a(l.start, "guide de démarrage")} t'accompagne sur ton premier lot.` },
    ],
    faq: [
      { q: "C'est quoi un outil pour rendre des vidéos uniques ?", a: "Un outil qui transforme une ou plusieurs vidéos en copies que les plateformes voient comme de nouveaux posts. Il change le fichier (métadonnées, encodage, hash) et, selon l'outil, ce que montre la vidéo. Tu peux ainsi publier le même contenu sur plusieurs comptes." },
      { q: "Changer les métadonnées suffit-il à rendre une vidéo unique ?", a: "Pas à lui seul. Les métadonnées donnent un fichier neuf, mais les plateformes comparent aussi l'image et le son. Un bon outil change le fichier et ajoute des changements visuels quand tu veux des posts qui ne ressemblent pas à des reposts." },
      { q: "Combien de copies puis-je faire à partir d'une vidéo ?", a: "Ça dépend de l'outil. Dans DuupFlow, il n'y a pas de limite fixe par vidéo : les copies sont décomptées de ton quota mensuel (300 vidéos en Solo, illimité en Pro et Agence), et la Duplication IA crée jusqu'à 50 versions visiblement différentes par vidéo." },
      { q: "Ces outils publient-ils les vidéos à ma place ?", a: "DuupFlow non : il crée les copies, et tu les télécharges ou tu les envoies sur Google Drive avant de les publier. Parmi les six outils comparés ici, c'est Reeep qui est fait pour publier : il poste des reels d'essai sur Instagram via l'API officielle." },
      { q: "Existe-t-il un outil gratuit pour rendre des vidéos uniques en masse ?", a: "UniqVid est gratuit, mais il traite une vidéo à la fois. Video Unique Booster propose un essai gratuit (10 vidéos par jour) et Duplyfi un essai de 3 jours. Les plans payants de DuupFlow commencent à 39 € par mois." },
    ],
    cta: [
      { title: "Besoin de copies uniques en volume ?", text: "DuupFlow transforme jusqu'à 40 vidéos par lot en copies uniques, avec des textes et sous-titres qui changent sur chaque copie.", button: "Essayer DuupFlow" },
      { title: "Une vidéo en entrée, des dizaines de copies uniques en sortie.", text: "Fichier neuf, rendu neuf, prêt pour chaque compte.", button: "Créer mon compte" },
    ],
  };
};

const COPY: Record<Lang, () => GuideCopy> = { en, fr };

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const lang: Lang = locale === "fr" ? "fr" : "en";
  return guideMetadata(lang, COPY[lang](), CANONICAL, PUBLISHED_AT);
}

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const lang: Lang = locale === "fr" ? "fr" : "en";
  return <GuideArticle lang={lang} copy={COPY[lang]()} canonical={CANONICAL} publishedAt={PUBLISHED_AT} ctaHref={CTA_HREF} />;
}
