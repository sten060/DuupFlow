// src/lib/ai-registry.ts
//
// ══ REGISTRE DES IA DE DUUPFLOW — LA SOURCE UNIQUE ══════════════════════════
//
// Toute IA appelée par DuupFlow (Claude, Gemini, Deepgram, Groq, WaveSpeed,
// Replicate…) est déclarée ICI : sur quel module, quel modèle, ce qu'elle
// décide, ce qu'elle NE décide PAS, pourquoi ce choix, ce qui se passe si elle
// tombe, et combien ça coûte. La page admin « IA » (/admin/ia) l'affiche telle
// quelle, avec le modèle réellement actif sur le serveur.
//
// 📜 Règles (ne pas dévier)
//   1. Nouvelle IA, nouveau modèle, rôle qui change → on met à jour CE fichier
//      dans le MÊME commit. Un appel IA absent d'ici est un bug.
//   2. Chaque fichier qui appelle une IA porte en tête la ligne
//      « Rôle IA : voir src/lib/ai-registry.ts → <id> ».
//   3. Le modèle par défaut écrit ici doit être le même que dans le code
//      (le test de cohérence le vérifie : scripts/ai-registry-check.mts).
//   4. Principe produit : l'IA fait ce qu'un humain ferait mal ou lentement
//      (lire, écrire, regarder). Tout ce qui PROTÈGE le user (placement,
//      bornes, quotas, facturation, sécurité du compte) reste du CODE.

export type AiProvider = "Anthropic (Claude)" | "Google (Gemini)" | "Deepgram" | "Groq" | "WaveSpeed (ByteDance)" | "Replicate" | "Local (whisper.cpp)" | "Claude du user (MCP)";

export type AiRole = {
  /** Identifiant stable, cité dans les commentaires du code. */
  id: string;
  /** Module de l'app tel que le user le voit. */
  module: string;
  /** Où on le trouve dans l'app. */
  where: string;
  /** « actif » = branché et appelé en prod. « inactif » = code présent mais
   *  plus appelé par l'interface (candidat au ménage ou à la relance). */
  status: "actif" | "inactif";
  provider: AiProvider;
  /** Modèle par défaut, tel qu'écrit dans le code. */
  model: string;
  /** Variable d'env qui remplace le modèle sans redéployer de code. */
  modelEnv?: string;
  /** Variable(s) d'env de la clé — on n'affiche JAMAIS la valeur, seulement
   *  « présente / absente ». */
  keyEnv: string[];
  /** En une phrase : ce que fait l'IA ici. */
  role: string;
  /** Ce que l'IA décide. */
  decides: string[];
  /** Ce que l'IA ne décide PAS (le code s'en charge). */
  neverDecides: string[];
  /** Pourquoi CETTE IA et pas une autre. */
  why: string;
  /** Si l'IA échoue ou n'a plus de crédit. */
  fallback: string;
  /** Coût et qui paie. */
  cost: string;
  /** Fichiers à ouvrir pour la faire évoluer (le 1er = l'appel). */
  files: string[];
  /** Pistes d'évolution connues. */
  next?: string;
};

export const AI_ROLES: AiRole[] = [
  /* ── Duplication IA en 1 clic ─────────────────────────────────────────── */
  {
    id: "ai-dup.inspect",
    module: "Duplication IA en 1 clic",
    where: "Dashboard → Duplication → IA (étape 1 : regarder la vidéo)",
    status: "actif",
    provider: "Google (Gemini)",
    model: "gemini-flash-latest",
    modelEnv: "AI_EDITOR_GEMINI_MODEL",
    keyEnv: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    role: "Regarde la vidéo du user une fois et dit ce qu'il y a dedans : textes déjà incrustés, visages, langue, voix.",
    decides: ["Où sont les visages et les textes existants", "La langue parlée", "S'il y a une voix"],
    neverDecides: ["Où poser les nouveaux textes (calcul géométrique dans analyze.ts)", "Combien de copies, quels réglages"],
    why: "Gemini lit le .mp4 en natif (image + son) : il voit la vidéo entière, pas quelques images. Flash = rapide et peu cher pour une simple inspection.",
    fallback: "Pas d'inspection → aucune zone libre → aucun texte ajouté. Les autres leviers (spoofer, visuels) restent.",
    cost: "Quelques centimes par vidéo, payé par DuupFlow.",
    files: ["src/lib/ai-editor/gemini.ts (inspectForDuplication)", "src/lib/ai-dup/analyze.ts"],
  },
  {
    id: "ai-dup.planner",
    module: "Duplication IA en 1 clic",
    where: "Dashboard → Duplication → IA (étape 2 : planifier les N copies)",
    status: "actif",
    provider: "Anthropic (Claude)",
    model: "claude-sonnet-5-5",
    modelEnv: "AI_DUP_MODEL",
    keyEnv: ["ANTHROPIC_API_KEY"],
    role: "Un seul appel planifie les N copies : écrit les textes (bonne langue, bon ton), choisit les styles, dose les leviers visuels.",
    decides: ["Le texte de chaque copie (caption, hook)", "Le style et l'ancre de chaque texte", "Le dosage des leviers visuels"],
    neverDecides: ["Le placement réel des textes, les bornes, la limite de textes, l'unicité (validate.ts repasse derrière)", "Le mode Invisible (aucun appel)"],
    why: "Écrire des textes naturels dans la langue de la vidéo demande un vrai modèle de langage. Sonnet suffit pour un plan JSON et coûte bien moins qu'Opus. Un seul appel pour N copies = coût constant.",
    fallback: "Plan de secours tiré au sort (validate.ts) : les copies sortent quand même, avec des textes moins personnalisés.",
    cost: "≈ 2 c fixe + quelques c par copie, en tokens (volume inclus du plan, puis solde du propriétaire).",
    files: ["src/lib/ai-dup/planner.ts", "src/lib/ai-dup/config.ts", "src/lib/ai-dup/validate.ts"],
  },
  {
    id: "ai-dup.verify",
    module: "Duplication IA en 1 clic",
    where: "Dashboard → Duplication → IA (étape 3 : contrôler chaque copie)",
    status: "actif",
    provider: "Anthropic (Claude)",
    model: "claude-sonnet-5-5",
    modelEnv: "AI_DUP_MODEL",
    keyEnv: ["ANTHROPIC_API_KEY"],
    role: "Regarde 1 image de chaque copie qui porte du texte : texte lisible ? rien sur le visage ? rien sous l'interface TikTok/Reels ?",
    decides: ["Copie bonne ou à refaire", "Une correction proposée (refaite une seule fois)"],
    neverDecides: ["Géométrie et validité du fichier (contrôlées par le code AVANT, gratuitement)"],
    why: "Un œil humain voit tout de suite un texte illisible ; le code non. Claude est multimodal et donne un verdict court.",
    fallback: "Pas de verdict → la copie est gardée (les contrôles code sont déjà passés).",
    cost: "Un petit appel par copie avec texte, en tokens.",
    files: ["src/lib/ai-dup/verify.ts", "src/lib/ai-dup/jobs.ts"],
  },

  /* ── Éditeur IA ───────────────────────────────────────────────────────── */
  {
    id: "ai-editor.reference",
    module: "Éditeur IA",
    where: "Éditeur IA → ajout d'une vidéo de référence",
    status: "actif",
    provider: "Google (Gemini)",
    model: "gemini-flash-latest",
    modelEnv: "AI_EDITOR_GEMINI_MODEL",
    keyEnv: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    role: "Regarde la vidéo de référence (celle qui a marché) et la décrit dans les unités du moteur : plans, captions (texte, style, position), mouvement, « pourquoi ça marche ».",
    decides: ["La lecture de la réf : ce qui est montré, écrit, comment"],
    neverDecides: ["Le montage final (c'est Claude qui monte)", "Les coupes et le rythme (détection FFmpeg, du code)"],
    why: "Seul modèle qui ingère une vidéo entière à fps élevé. L'alias « latest » suit Google qui retire les anciens modèles.",
    fallback: "Le reste du profil (rythme, couleurs, images clés, transcription) fonctionne sans.",
    cost: "Quelques centimes par référence, payé par DuupFlow.",
    files: ["src/lib/ai-editor/gemini.ts (analyzeReferenceWithGemini)", "src/lib/ai-editor/analyze.ts", "src/lib/ai-editor/ANALYSE-REF.md"],
  },
  {
    id: "ai-editor.material",
    module: "Éditeur IA",
    where: "Éditeur IA → ajout de matière (rushs)",
    status: "actif",
    provider: "Google (Gemini)",
    model: "gemini-flash-latest",
    modelEnv: "AI_EDITOR_GEMINI_MODEL",
    keyEnv: ["GEMINI_API_KEY", "GOOGLE_API_KEY"],
    role: "Décrit chaque rush du user, moment par moment, pour que le monteur sache quoi prendre.",
    decides: ["La description des segments et des moments forts"],
    neverDecides: ["Ce qui est coupé ou gardé au montage"],
    why: "Même raison que la réf : il voit la vidéo réelle. Le monteur (Claude) ne regarde pas un .mp4 directement.",
    fallback: "Matière sans description : utilisable, choisie moins finement.",
    cost: "Quelques centimes par rush, payé par DuupFlow.",
    files: ["src/lib/ai-editor/gemini.ts (describeMaterial)", "src/lib/ai-editor/analyze.ts"],
  },
  {
    id: "transcription",
    module: "Transcription (Éditeur IA, sous-titres Duplication, Fast Edit)",
    where: "Partout où il y a des sous-titres ou un nettoyage de rush",
    status: "actif",
    provider: "Deepgram",
    model: "nova-3",
    modelEnv: "DEEPGRAM_MODEL",
    keyEnv: ["DEEPGRAM_API_KEY"],
    role: "Transforme la voix en texte, mot à mot, avec l'instant exact de chaque mot.",
    decides: ["Le texte dit et son horodatage"],
    neverDecides: ["Ce qu'on coupe (blancs et reprises : calculés par le code)", "Le style des sous-titres"],
    why: "Transcrit ce qui est VRAIMENT dit (hésitations, reprises) — Whisper lisse tout, ce qui casse le nettoyage du rush. Horodatage par mot natif = karaoké juste. Français + anglais mélangés (language=multi).",
    fallback: "Pas de transcription → pas de sous-titres sur cette vidéo (une note le dit au user), le reste continue.",
    cost: "≈ 0,26 $ par heure d'audio, payé par DuupFlow.",
    files: ["src/lib/ai-editor/transcribe-deepgram.ts", "src/app/dashboard/videos/text-overlay.ts", "src/app/api/fast-edit/render/route.ts"],
  },
  {
    id: "ai-editor.builtin-chat",
    module: "Éditeur IA — Claude intégré",
    where: "Éditeur IA → panneau de chat",
    status: "actif",
    provider: "Anthropic (Claude)",
    model: "claude-sonnet-5-5",
    keyEnv: ["ANTHROPIC_API_KEY"],
    role: "Le monteur : discute avec le user et fabrique les variantes avec les mêmes outils que le connecteur MCP (lire la réf, la matière, créer/modifier une variante).",
    decides: ["Le montage : quels plans, quel ordre, quels textes, quels styles", "Quels outils appeler"],
    neverDecides: ["Le rendu vidéo (moteur FFmpeg)", "Les limites de plan et le budget tokens (code)"],
    why: "Il faut un vrai agent qui raisonne et enchaîne des outils. Sonnet 5.5 = le meilleur rapport qualité/prix pour un agent qui tourne souvent.",
    fallback: "Refus de sécurité → l'API relance sur un autre modèle (fallbacks). Plus de tokens → le chat s'arrête avec un lien vers l'abonnement.",
    cost: "Tokens réels ×2 (1 € = 10 000 tokens) : volume inclus du plan, puis solde du propriétaire du compte.",
    files: ["src/lib/ai-editor/builtin-chat.ts", "src/app/api/ai-editor/chat/route.ts", "src/lib/ai-editor/mcp-tools.ts"],
  },
  {
    id: "ai-editor.mcp",
    module: "Éditeur IA — connecteur MCP",
    where: "Claude du user (claude.ai, Claude Desktop) branché sur DuupFlow",
    status: "actif",
    provider: "Claude du user (MCP)",
    model: "celui choisi par le user",
    keyEnv: [],
    role: "Même rôle de monteur que Claude intégré, mais c'est le Claude DU USER qui travaille, via nos outils MCP.",
    decides: ["Le montage, comme Claude intégré"],
    neverDecides: ["Tout ce que nos outils refusent (droits, quotas, bornes)"],
    why: "Le user a souvent déjà Claude : zéro coût IA pour nous, et il voit les images clés (multimodal).",
    fallback: "Sans connexion, le user utilise Claude intégré.",
    cost: "0 pour DuupFlow (payé par l'abonnement Claude du user).",
    files: ["src/app/api/ai-editor/mcp/route.ts", "src/lib/ai-editor/mcp-tools.ts", "src/lib/ai-editor/README.md"],
  },

  /* ── Fast Edit ────────────────────────────────────────────────────────── */
  {
    id: "fast-edit.art-director",
    module: "Fast Edit",
    where: "Fast Edit → Variantes > 1 + choix « Variantes IA » (badge Tokens). L'autre choix, « Variantes classiques » (Gratuit), n'appelle aucune IA",
    status: "actif",
    provider: "Anthropic (Claude)",
    model: "claude-sonnet-5-5",
    modelEnv: "FAST_EDIT_ART_MODEL",
    keyEnv: ["ANTHROPIC_API_KEY"],
    role: "Directeur artistique ENCADRÉ : regarde une image de la vidéo et choisit, pour chaque groupe de zones et chaque variante, un style dans un CATALOGUE FERMÉ (texte sans fond de telle couleur, ou couple fond/texte).",
    decides: [
      "Avec ou sans fond pour chaque groupe de zones (tout peut varier : c'est le principe d'une variante)",
      "Les couleurs, uniquement parmi le catalogue (variants.ts → STYLE_OPTIONS, teintes douces comprises : gris, crème, sable, bordeaux, vert sapin, rose poudré) — jamais une couleur inventée",
      "RÈGLES DE DESIGN qu'on lui donne : garder l'AMBIANCE du template (sobre reste sobre) ; s'inspirer des couleurs principales de la VIDÉO (robe rose → texte blanc + fond rose) ; jouer sur l'INVERSION des couleurs entre zones ; lisibilité sur l'image ; harmonie",
    ],
    neverDecides: [
      "Les RÈGLES, vérifiées par le CODE derrière chaque choix (pickFromIds + curatedSheets) : style hors catalogue, deux groupes de même couleur dominante, doublon dans la série ou copie de l'original → choix écarté, remplacé par un tirage au hasard dans les mêmes règles",
      "La RECETTE (vérifiée par le code) : nombre de couleurs vives d'une variante = celui du template. Sobres = blanc, noir, bleu nuit, gris, crème, sable, bordeaux, vert sapin ; le reste = vives",
      "Les CERCLES (code, variants.ts → extraVivid), selon le nombre total de variantes : 2–3 → toutes dans la recette ; 4–6 → les 2 dernières peuvent ajouter 1 couleur vive ; 7–10 → les 3 premières dans la recette, puis +1, les 2 dernières +2",
      "Les zones de même style sur le template restent identiques entre elles (groupes)",
      "La FORME du fond (code, curatedSheets) : « ligne par ligne » en priorité (bandes collées qui épousent chaque ligne, comme le texte natif Instagram — moins encombrant). La zone avec fond la plus grosse l'a toujours ; les autres 2 fois sur 3, sinon un bloc unique ajusté au texte (aucun surplus, même avec un emoji en bout de ligne). Les deux formes peuvent cohabiter, jamais le bloc sur la plus grosse zone",
      "La TAILLE (variants.ts → sizeScales) : ± 10 % par variante ; fond ajouté sur une zone sans fond → réduite en priorité ; hiérarchie des tailles du template toujours respectée",
      "La position et la police (police sobre de la même famille), le mot actif des sous-titres",
      "Le hasard entre lancements : catalogue présenté dans un ordre propre au lancement + graine = template + lancement",
    ],
    why: "Décembre 2026 : l'IA libre faisait des variantes criardes, le pur hasard du code ne voyait pas la vidéo (couleurs incohérentes, texte illisible sur l'image). Compromis validé par Sten le 12/12 : l'IA juge l'harmonie en regardant l'image, le code garde les règles.",
    fallback: "Plus de tokens : le choix « Variantes IA » est grisé, seules les variantes classiques (tirage au hasard dans les mêmes règles, gratuit) restent possibles. Image introuvable ou échec → même tirage, la série part quand même.",
    cost: "≈ 1 à 3 c (100 à 300 tokens) par template et par lancement, image comprise, payé en tokens par le propriétaire (estimation affichée avant de lancer).",
    files: ["src/lib/fast-edit/art-director.ts (directArt)", "src/lib/fast-edit/variants.ts (STYLE_OPTIONS, pickFromIds, curatedSheets)", "src/lib/fast-edit/variant-store.ts", "src/app/api/fast-edit/render/route.ts"],
  },
  {
    id: "fast-edit.captions",
    module: "Fast Edit",
    where: "Fast Edit → Variantes > 1 + « Varier la caption » coché",
    status: "actif",
    provider: "Anthropic (Claude)",
    model: "claude-sonnet-5-5",
    modelEnv: "FAST_EDIT_VARIANTS_MODEL",
    keyEnv: ["ANTHROPIC_API_KEY"],
    role: "Reformule la caption du user pour chaque variante (même sens, mots différents). C'est TOUT.",
    decides: ["Le texte reformulé des captions"],
    neverDecides: [
      "Le STYLE des variantes : c'est le directeur artistique (fast-edit.art-director) et les règles du code",
      "La TAILLE, la position et la police des zones",
    ],
    why: "Reformuler une caption est un travail d'écriture court : Sonnet 5.5 suffit (Opus testé puis écarté par Sten le 12/12).",
    fallback: "Plus de tokens ou échec → captions d'origine gardées (une note le dit).",
    cost: "≈ 200 tokens par groupe de variantes (estimation affichée avant de lancer), payé en tokens par le propriétaire.",
    files: ["src/lib/fast-edit/variants-ai.ts (rewriteCaptions)", "src/lib/fast-edit/variant-store.ts"],
  },

  /* ── Images ───────────────────────────────────────────────────────────── */
  {
    id: "images.generate",
    module: "Variation IA (images)",
    where: "Dashboard → Variation IA",
    status: "actif",
    provider: "WaveSpeed (ByteDance)",
    model: "seedream-v4.5/edit",
    keyEnv: ["WAVESPEED_API_KEY"],
    role: "Génère des variations d'une photo (même personne, autre pose / décor / tenue) à partir d'une consigne.",
    decides: ["Les pixels de l'image générée"],
    neverDecides: ["Le prompt de base (lib/ai/variation-prompt.ts)", "Le prix (tokens débités d'avance par le code, remboursés si échec)"],
    why: "Seedream édite une image existante en gardant l'identité de la personne, là où un générateur classique invente un nouveau visage.",
    fallback: "Jusqu'à 3 essais sur erreur passagère, puis message d'erreur (dont refus NSFW explicite) et tokens remboursés.",
    cost: "Payé par DuupFlow à chaque image, débité en tokens au user avant génération.",
    files: ["src/app/api/generate/route.ts", "src/lib/ai/variation-prompt.ts"],
  },

  /* ── Inactifs : code présent, plus appelé par l'interface ─────────────── */
  {
    id: "ai-editor.director",
    module: "Éditeur IA — ancien « directeur »",
    where: "Route /api/ai-editor/generate (plus appelée par l'interface)",
    status: "inactif",
    provider: "Groq",
    model: "llama-3.3-70b-versatile",
    modelEnv: "GROQ_DIRECTOR_MODEL",
    keyEnv: ["GROQ_API_KEY"],
    role: "Produisait des plans de montage côté serveur à partir du texte de la réf.",
    decides: ["Plans de montage (quand il était actif)"],
    neverDecides: ["—"],
    why: "Remplacé par Claude intégré, qui voit les images et enchaîne des outils.",
    fallback: "—",
    cost: "Quasi nul.",
    files: ["src/lib/ai-editor/director.ts", "src/app/api/ai-editor/generate/route.ts"],
    next: "À supprimer au prochain ménage, sauf besoin d'un mode sans Claude.",
  },
  {
    id: "transcription.groq",
    module: "Transcription — ancien moteur",
    where: "Plus appelé",
    status: "inactif",
    provider: "Groq",
    model: "whisper-large-v3-turbo",
    keyEnv: ["GROQ_API_KEY"],
    role: "Ancienne transcription rapide.",
    decides: ["—"],
    neverDecides: ["—"],
    why: "Remplacé par Deepgram : Whisper lisse les hésitations et casse la détection des reprises.",
    fallback: "—",
    cost: "—",
    files: ["src/lib/ai-editor/transcribe-groq.ts"],
    next: "À supprimer au prochain ménage.",
  },
  {
    id: "transcription.local",
    module: "Transcription — locale",
    where: "Plus appelé (outil de dev du /studio)",
    status: "inactif",
    provider: "Local (whisper.cpp)",
    model: "ggml-base",
    modelEnv: "WHISPER_MODEL",
    keyEnv: [],
    role: "Transcription sur la machine, sans API.",
    decides: ["—"],
    neverDecides: ["—"],
    why: "Remplacé par Deepgram (pas de binaire à installer sur Railway, verbatim).",
    fallback: "—",
    cost: "CPU du serveur.",
    files: ["src/lib/studio/transcribe.ts"],
  },
  {
    id: "images.enhance",
    module: "Amélioration de visage",
    where: "Page /dashboard/enhance (absente du menu)",
    status: "inactif",
    provider: "Replicate",
    model: "tencentarc/gfpgan v1.4",
    keyEnv: ["REPLICATE_API_TOKEN"],
    role: "Nettoyait/affinait les visages d'une image.",
    decides: ["Les pixels du visage"],
    neverDecides: ["—"],
    why: "Ancienne feature, plus mise en avant.",
    fallback: "—",
    cost: "Payé par DuupFlow par image.",
    files: ["src/lib/ai/enhance.ts", "src/app/dashboard/enhance/actions.ts"],
    next: "Relancer ou supprimer.",
  },
];

/** Modèle réellement utilisé sur CE serveur (surcharge d'env comprise). */
export function liveModel(r: AiRole): { model: string; overridden: boolean } {
  const env = r.modelEnv ? process.env[r.modelEnv] : undefined;
  return env ? { model: env, overridden: true } : { model: r.model, overridden: false };
}

/** La clé est-elle présente ? (jamais la valeur) */
export function keyConfigured(r: AiRole): boolean | null {
  if (!r.keyEnv.length) return null;
  return r.keyEnv.some((k) => !!process.env[k]);
}
