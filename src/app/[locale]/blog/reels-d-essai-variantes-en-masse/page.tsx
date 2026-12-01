// Guide « trial reels » en masse (FR + EN indexés).
// Le dossier porte le slug FR ; l'adresse EN est traduite dans routes.ts
// (/blog/trial-reels-variations-at-scale).
//
// Fonctionnement des reels d'essai : aide officielle Instagram
// (help.instagram.com/1013292530224018), lue le 30/11/2026. Méthode : celle de
// Sten, 5 reels d'essai par jour sur un compte (aucun chiffre de résultat).

import type { Metadata } from "next";
import { publicPath } from "@/lib/i18n/routes";
import GuideArticle, { a, guideMetadata, type GuideCopy, type Lang } from "../_components/GuideArticle";

const SLUG = "reels-d-essai-variantes-en-masse";
const PUBLISHED_AT = "2026-11-30";
const CANONICAL: Record<Lang, string> = {
  fr: publicPath("fr", `/blog/${SLUG}`),
  en: publicPath("en", `/blog/${SLUG}`),
};
const CTA_HREF = "/register?utm_source=blog&utm_medium=organic&utm_campaign=trial_reels";

const L = (lang: Lang) => ({
  metaghost: publicPath(lang, "/metaghost-alternative"),
  reeep: publicPath(lang, "/reeep-alternative"),
  captions: publicPath(lang, "/docs/textes-video"),
  start: publicPath(lang, "/docs/premiers-pas"),
  aiDup: publicPath(lang, "/docs/duplication-ia"),
  bulk: publicPath(lang, "/blog/meilleur-outil-uniquifier-videos-en-masse"),
});
const IG_HELP = "https://help.instagram.com/1013292530224018/";

const en = (): GuideCopy => {
  const l = L("en");
  return {
    title: "How to Create Trial Reels Variations at Scale (2026)",
    description:
      "A step-by-step method to test one winning video as many Instagram trial reels: make 10 to 50 unique variants, post on a schedule, keep the winners.",
    h1: "How to create trial reels variations at scale",
    crumb: "Trial reels at scale",
    tag: "Guide",
    reading: 7,
    sections: [
      { id: "what", label: "What a trial reel is" },
      { id: "why", label: "Why test in volume" },
      { id: "method", label: "The method, step by step" },
      { id: "mistakes", label: "Mistakes to avoid" },
      { id: "faq", label: "FAQ" },
    ],
    body: [
      { t: "lead", html: "<strong>Short answer:</strong> start from a video that already worked, turn it into 10 to 50 unique variants with a different look on each, and post a few of them every day as Instagram trial reels, at fixed times. Trial reels go to people who don't follow you first, so you can test without filling your followers' feed. Keep the variants that win and share them with everyone." },
      { t: "p", html: "This is the routine we run ourselves: 5 trial reels a day on one account. Here's how it works, and how to produce the variants without editing each one by hand." },

      { t: "h2", id: "what", html: "What is an Instagram trial reel?" },
      { t: "p", html: `A trial reel is a reel shown to people who don't follow you before anyone else. You turn on <strong>Trial</strong> just before sharing. According to ${a(IG_HELP, "Instagram's help center", true)}:` },
      { t: "ul", items: [
        "Your followers don't see it in their feed or in the Reels tab, and it isn't on your profile grid unless you share it to everyone.",
        "Some followers can still come across it, for example if someone sends it to them in a message or on a page of reels with the same audio.",
        "You get insights (views, likes, comments, shares) within 24 hours.",
        "If it performs well, you tap <strong>Share to everyone</strong>. You can also turn on \"Share to everyone automatically\", and Instagram does it for you based on views and engagement.",
        "Trial reels are ranked on their own and don't affect how your regular reels perform.",
      ] },
      { t: "p", html: "To get the option, you need a public account with at least 200 followers (professional account) or 1,000 followers (personal account). If your account becomes ineligible for recommendations, you lose access until it's eligible again." },
      { t: "p", html: "One line on that help page matters a lot here: Instagram says a trial reel <strong>may get limited reach if it detects you've already shared the same content</strong>. That's why every variant has to be a new video, not a re-upload." },

      { t: "h2", id: "why", html: "Why test in volume" },
      { t: "p", html: "One trial reel tells you very little. A video can flop because of its hook, its first second, its text, its subtitles, or just the day it went out. Testing many variants of the same video tells you which change made the difference." },
      { t: "ul", items: [
        "<strong>Find winning hooks faster.</strong> 5 trials a day is 35 tests a week, from one or two source videos.",
        "<strong>Protect the account.</strong> Trials go to non-followers first, so a weak test doesn't land in your followers' feed.",
        "<strong>Reuse what already works</strong> instead of filming something new every day.",
      ] },

      { t: "h2", id: "method", html: "The method, step by step" },
      { t: "h3", html: "Step 1: Start from a video that already worked" },
      { t: "p", html: "Pick a reel with strong views or retention on your account, or a format you know works in your niche. Variants of a weak video stay weak. One good source video can feed a full week of trials." },
      { t: "h3", html: "Step 2: Create 10 to 50 variants with DuupFlow" },
      { t: "p", html: `Upload the video in DuupFlow's Simple mode (up to 40 videos per batch) and choose how many copies you want. Then:` },
      { t: "ul", items: [
        "<strong>Pick an intensity.</strong> Balanced is the recommended setting. It turns on the right packs for you: new metadata and technical settings, invisible pixel noise, audio changes, plus light motion and colour changes.",
        "<strong>Add your hook as a caption</strong> and turn on <strong>Vary on every copy</strong>. Each copy gets a different mix of fonts, backgrounds and colours.",
        "<strong>Add automatic subtitles</strong>: karaoke, word by word, TikTok banner or classic. With Vary on every copy, the subtitle style changes from copy to copy too.",
        "<strong>Save it as a template</strong>, so tomorrow's batch takes one click.",
      ] },
      { t: "p", html: `Want to test different hook texts? Run one batch per hook: with a template it's the same settings in one click. Want versions that look clearly different? ${a(l.aiDup, "AI Duplication")} creates up to 50 per video, guided by your own instructions. Captions and subtitles are on the Pro and Agency plans; the ${a(l.captions, "captions and subtitles guide")} shows every setting.` },
      { t: "callout", n: 0 },
      { t: "h3", html: "Step 3: Post trial reels at fixed times" },
      { t: "ul", items: [
        "Choose a fixed number per day (we run 5) and fixed time slots, so results stay comparable.",
        "Create each one as a new reel and turn on <strong>Trial</strong> before you tap Share.",
        "Name your variants (V01, V02…) and note what each one changes: hook, caption style, subtitles.",
        "DuupFlow doesn't post for you. Download the copies or send them to Google Drive, then post them from Instagram.",
      ] },
      { t: "h3", html: "Step 4: Keep the winners" },
      { t: "ul", items: [
        "Wait at least 24 hours for insights, then compare variants of the same source video with each other.",
        "Share the winners to everyone from the reel's insights, or let automatic sharing do it.",
        "Put the winning hook or style into your next batch, and start again.",
      ] },

      { t: "h2", id: "mistakes", html: "Mistakes to avoid" },
      { t: "ul", items: [
        "<strong>Posting the same video as is.</strong> Instagram says it may limit the reach of a trial reel when it detects content you've already shared. Every trial needs to be a new file.",
        "<strong>Testing too many things at once.</strong> If the hook, subtitles and music all change, you won't know what worked. Change one or two things per round.",
        "<strong>Posting a trial reel as a regular reel by mistake.</strong> Check that Trial is on before you tap Share, or the test lands on your grid and in your followers' feed.",
        "<strong>Judging too early.</strong> Instagram notes that trial reels can take longer to get views, because they go to people who don't follow you.",
        "<strong>Starting from a weak video.</strong> Fifty variants of a flop rarely make a hit.",
      ] },
      { t: "p", html: `Comparing tools before you start? See ${a(l.bulk, "the best bulk video uniquifiers compared")}, or how DuupFlow stacks up against ${a(l.reeep, "Reeep")} and ${a(l.metaghost, "MetaGhost")}. New to DuupFlow? Start with the ${a(l.start, "getting started guide")}.` },
    ],
    faq: [
      { q: "How many trial reels can I post per day?", a: "Instagram's help center doesn't give a fixed number. We post 5 a day on one account, at fixed times. On a newer account, start lower and watch your reach before going up." },
      { q: "Why don't I see the Trial option?", a: "You need a public account with at least 200 followers for a professional account, or 1,000 for a personal account. Accounts that are ineligible for recommendations also lose access until they're eligible again." },
      { q: "Do I need to change the video for every trial reel?", a: "Yes. Instagram says a trial reel may get limited reach if it detects you've already shared the same content. Each trial should be a new file, and ideally look a bit different too." },
      { q: "How do I make a winning trial reel public?", a: "Open the reel's insights and tap Share to everyone. It then appears on your grid and can reach your followers. You can also turn on Share to everyone automatically in the trial settings." },
      { q: "Does DuupFlow post trial reels for me?", a: "No. DuupFlow creates the unique variants; you download them or send them to Google Drive, then post them on Instagram. If you want a tool that publishes trial reels on one Instagram account, Reeep does that." },
    ],
    cta: [
      { title: "Make your trial reel variants in one batch.", text: "Up to 40 videos per batch, with captions and subtitles that change on every copy.", button: "Try DuupFlow" },
      { title: "Test more hooks without filming more.", text: "Turn one winning video into dozens of unique trial reels.", button: "Create your account" },
    ],
  };
};

const fr = (): GuideCopy => {
  const l = L("fr");
  return {
    title: "Créer des variantes de reels d'essai en masse (2026)",
    description:
      "La méthode pour tester une vidéo gagnante en dizaines de reels d'essai Instagram : 10 à 50 variantes uniques, un rythme fixe, et tu gardes les gagnantes.",
    h1: "Comment créer des variantes de reels d'essai en masse",
    crumb: "Reels d'essai en masse",
    tag: "Guide",
    reading: 7,
    sections: [
      { id: "what", label: "C'est quoi un reel d'essai" },
      { id: "why", label: "Pourquoi tester en volume" },
      { id: "method", label: "La méthode pas à pas" },
      { id: "mistakes", label: "Les erreurs à éviter" },
      { id: "faq", label: "Questions fréquentes" },
    ],
    body: [
      { t: "lead", html: "<strong>Réponse courte :</strong> pars d'une vidéo qui a déjà marché, transforme-la en 10 à 50 variantes uniques avec un rendu différent sur chacune, et publie-en quelques-unes chaque jour en reels d'essai Instagram, à heures fixes. Les reels d'essai sont d'abord montrés aux gens qui ne te suivent pas : tu testes sans remplir le fil de tes abonnés. Garde les variantes qui gagnent et partage-les avec tout le monde." },
      { t: "p", html: "C'est la routine qu'on applique nous-mêmes : 5 reels d'essai par jour sur un compte. Voici comment ça marche, et comment produire les variantes sans monter chacune à la main." },

      { t: "h2", id: "what", html: "C'est quoi un reel d'essai sur Instagram ?" },
      { t: "p", html: `Un reel d'essai est un reel montré d'abord aux gens qui ne te suivent pas. Tu actives <strong>Essai</strong> juste avant de publier. D'après ${a(IG_HELP, "l'aide officielle d'Instagram", true)} :` },
      { t: "ul", items: [
        "Tes abonnés ne le voient ni dans leur fil ni dans l'onglet Reels, et il n'apparaît pas sur ta grille, sauf si tu décides de le partager avec tout le monde.",
        "Certains abonnés peuvent quand même tomber dessus, par exemple si quelqu'un leur envoie en message, ou sur une page de reels qui utilisent le même son.",
        "Tu as les statistiques (vues, j'aime, commentaires, partages) sous 24 heures.",
        "S'il marche bien, tu appuies sur <strong>Partager avec tout le monde</strong>. Tu peux aussi activer le partage automatique : Instagram le fait pour toi selon les vues et l'engagement.",
        "Les reels d'essai sont classés à part et n'ont pas d'effet sur les performances de tes reels classiques.",
      ] },
      { t: "p", html: "Pour avoir l'option, il te faut un compte public avec au moins 200 abonnés (compte professionnel) ou 1 000 abonnés (compte personnel). Si ton compte n'est plus éligible aux recommandations, tu perds l'accès jusqu'à ce qu'il le redevienne." },
      { t: "p", html: "Une phrase de cette page d'aide compte beaucoup ici : Instagram indique qu'un reel d'essai <strong>peut avoir une portée limitée s'il détecte que tu as déjà publié le même contenu</strong>. C'est pour ça que chaque variante doit être une nouvelle vidéo, pas un simple re-upload." },

      { t: "h2", id: "why", html: "Pourquoi tester en volume" },
      { t: "p", html: "Un seul reel d'essai t'apprend peu de chose. Une vidéo peut faire un flop à cause de son hook, de sa première seconde, de son texte, de ses sous-titres, ou simplement du jour de publication. En testant plein de variantes d'une même vidéo, tu sais quel changement a fait la différence." },
      { t: "ul", items: [
        "<strong>Tu trouves les bons hooks plus vite.</strong> 5 essais par jour, ça fait 35 tests par semaine, à partir d'une ou deux vidéos sources.",
        "<strong>Tu protèges ton compte.</strong> Les essais partent d'abord vers des non-abonnés : un test raté n'arrive pas dans le fil de tes abonnés.",
        "<strong>Tu réutilises ce qui marche déjà</strong> au lieu de tourner une nouvelle vidéo chaque jour.",
      ] },

      { t: "h2", id: "method", html: "La méthode pas à pas" },
      { t: "h3", html: "Étape 1 : pars d'une vidéo qui a déjà marché" },
      { t: "p", html: "Choisis un reel avec de bonnes vues ou une bonne rétention sur ton compte, ou un format dont tu sais qu'il marche dans ta niche. Les variantes d'une vidéo faible restent faibles. Une bonne vidéo source peut nourrir une semaine entière d'essais." },
      { t: "h3", html: "Étape 2 : crée 10 à 50 variantes avec DuupFlow" },
      { t: "p", html: "Envoie la vidéo dans le mode Simple de DuupFlow (jusqu'à 40 vidéos par lot) et choisis le nombre de copies. Ensuite :" },
      { t: "ul", items: [
        "<strong>Choisis une intensité.</strong> Équilibré est le réglage conseillé. Il active les bons packs pour toi : nouvelles métadonnées et réglages techniques, bruit de pixels invisible, changements audio, plus de légers changements de mouvement et de couleurs.",
        "<strong>Ajoute ton hook en texte</strong> et active <strong>Varier sur chaque copie</strong>. Chaque copie reçoit un mélange différent de polices, de fonds et de couleurs.",
        "<strong>Ajoute des sous-titres automatiques</strong> : karaoké, mot par mot, bandeau TikTok ou classique. Avec Varier sur chaque copie, le style des sous-titres change aussi d'une copie à l'autre.",
        "<strong>Enregistre le tout en template</strong> : le lot du lendemain se lance en un clic.",
      ] },
      { t: "p", html: `Tu veux tester plusieurs textes de hook ? Lance un lot par hook : avec un template, ce sont les mêmes réglages en un clic. Tu veux des versions qui se voient vraiment différentes ? La ${a(l.aiDup, "Duplication IA")} en crée jusqu'à 50 par vidéo, guidées par tes propres consignes. Les textes et sous-titres sont inclus dans les plans Pro et Agence ; le ${a(l.captions, "guide des textes et sous-titres")} détaille chaque réglage.` },
      { t: "callout", n: 0 },
      { t: "h3", html: "Étape 3 : publie tes reels d'essai à heures fixes" },
      { t: "ul", items: [
        "Fixe un nombre par jour (on en publie 5) et des créneaux fixes, pour que les résultats restent comparables.",
        "Crée chaque reel comme un nouveau reel et active <strong>Essai</strong> avant d'appuyer sur Partager.",
        "Nomme tes variantes (V01, V02…) et note ce que chacune change : hook, style du texte, sous-titres.",
        "DuupFlow ne publie pas à ta place. Télécharge les copies ou envoie-les sur Google Drive, puis publie-les depuis Instagram.",
      ] },
      { t: "h3", html: "Étape 4 : garde les gagnantes" },
      { t: "ul", items: [
        "Attends au moins 24 heures pour avoir les statistiques, puis compare entre elles les variantes d'une même vidéo source.",
        "Partage les gagnantes avec tout le monde depuis les statistiques du reel, ou laisse le partage automatique le faire.",
        "Reprends le hook ou le style gagnant dans ton prochain lot, et recommence.",
      ] },

      { t: "h2", id: "mistakes", html: "Les erreurs à éviter" },
      { t: "ul", items: [
        "<strong>Publier la même vidéo telle quelle.</strong> Instagram indique qu'il peut limiter la portée d'un reel d'essai quand il reconnaît un contenu déjà publié. Chaque essai doit être un nouveau fichier.",
        "<strong>Tester trop de choses à la fois.</strong> Si le hook, les sous-titres et la musique changent en même temps, tu ne sauras pas ce qui a marché. Change une ou deux choses par série.",
        "<strong>Publier un reel d'essai en reel classique par erreur.</strong> Vérifie qu'Essai est activé avant d'appuyer sur Partager, sinon le test arrive sur ta grille et dans le fil de tes abonnés.",
        "<strong>Juger trop tôt.</strong> Instagram précise que les reels d'essai peuvent mettre plus de temps à faire des vues, parce qu'ils sont montrés à des gens qui ne te suivent pas.",
        "<strong>Partir d'une vidéo faible.</strong> Cinquante variantes d'un flop font rarement un carton.",
      ] },
      { t: "p", html: `Tu compares les outils avant de te lancer ? Regarde ${a(l.bulk, "les meilleurs outils pour rendre des vidéos uniques en masse")}, ou DuupFlow face à ${a(l.reeep, "Reeep")} et à ${a(l.metaghost, "MetaGhost")}. Tu débutes sur DuupFlow ? Commence par le ${a(l.start, "guide de démarrage")}.` },
    ],
    faq: [
      { q: "Combien de reels d'essai puis-je publier par jour ?", a: "L'aide d'Instagram ne donne pas de chiffre fixe. On en publie 5 par jour sur un compte, à heures fixes. Sur un compte plus récent, commence plus bas et surveille ta portée avant d'augmenter." },
      { q: "Pourquoi je ne vois pas l'option Essai ?", a: "Il te faut un compte public avec au moins 200 abonnés pour un compte professionnel, ou 1 000 pour un compte personnel. Un compte qui n'est plus éligible aux recommandations perd aussi l'accès jusqu'à ce qu'il le redevienne." },
      { q: "Faut-il modifier la vidéo pour chaque reel d'essai ?", a: "Oui. Instagram indique qu'un reel d'essai peut avoir une portée limitée s'il détecte que tu as déjà publié le même contenu. Chaque essai doit être un nouveau fichier, et idéalement se voir un peu différent." },
      { q: "Comment rendre public un reel d'essai qui marche ?", a: "Ouvre les statistiques du reel et appuie sur Partager avec tout le monde. Il apparaît alors sur ta grille et peut toucher tes abonnés. Tu peux aussi activer le partage automatique dans les réglages de l'essai." },
      { q: "DuupFlow publie-t-il les reels d'essai à ma place ?", a: "Non. DuupFlow crée les variantes uniques ; tu les télécharges ou tu les envoies sur Google Drive, puis tu les publies sur Instagram. Si tu veux un outil qui publie les reels d'essai sur un compte Instagram, Reeep fait ça." },
    ],
    cta: [
      { title: "Crée tes variantes de reels d'essai en un seul lot.", text: "Jusqu'à 40 vidéos par lot, avec des textes et sous-titres qui changent sur chaque copie.", button: "Essayer DuupFlow" },
      { title: "Teste plus de hooks sans tourner plus.", text: "Transforme une vidéo gagnante en dizaines de reels d'essai uniques.", button: "Créer mon compte" },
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
