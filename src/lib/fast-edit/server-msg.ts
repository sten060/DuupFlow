// Messages renvoyés par les routes /api/fast-edit/* dans la langue du compte.
//
// Les messages restent écrits en français dans les routes (lisibles pour
// l'équipe) ; feT() les traduit en anglais quand le cookie de langue n'est pas
// « fr ». Un message absent de la table est renvoyé tel quel : ajoute sa
// traduction ici quand tu en crées un nouveau.
import "server-only";
import { cookies } from "next/headers";
import { getServerLocale } from "@/lib/i18n/server";

export type FeLang = "fr" | "en";

const EN: Record<string, string> = {
  "Non connecté.": "Not signed in.",
  "Fast Edit est inclus dans les plans Pro et Agence.": "Fast Edit is included in the Pro and Agency plans.",
  "Fast Edit est en construction.": "Fast Edit is under construction.",
  "Une série est déjà en cours de montage : attends qu'elle se termine.": "A series is already being edited: wait for it to finish.",
  "Demande trop lourde : lance moins de montages à la fois.": "Request too large: launch fewer edits at once.",
  "Envoi illisible.": "Unreadable request.",
  "Template trop lourd : retire une image ou allège-la.": "Template too heavy: remove an image or make it lighter.",
  "Nom manquant.": "Name missing.",
  "Template vide.": "Empty template.",
  "Aucun montage à dupliquer.": "No edit to duplicate.",
  "Nombre de variantes invalide.": "Invalid number of variants.",
  "Une duplication est déjà en cours : attends qu'elle se termine.": "A duplication is already running: wait for it to finish.",
  "Série introuvable : relance les montages.": "Series not found: launch the edits again.",
  "Format non pris en charge (MP4, MOV, WEBM, MP3, M4A, WAV).": "Unsupported format (MP4, MOV, WEBM, MP3, M4A, WAV).",
  "Vidéo vide.": "Empty video.",
  "Vidéo trop lourde (2 Go max) : compresse-la (Compresseur) puis réessaie.": "Video too large (2 GB max): compress it (Compressor) and try again.",
  "Trop de vidéos en attente : lance (ou recharge) ta série avant d'en envoyer d'autres.": "Too many videos waiting: launch (or reload) your series before sending more.",
  "Trop de vidéos lourdes en attente (8 Go max) : lance ta série avant d'en envoyer d'autres.": "Too many large videos waiting (8 GB max): launch your series before sending more.",
  "Le serveur est très chargé en ce moment : réessaie dans quelques minutes.": "The server is very busy right now: try again in a few minutes.",
  "Nom de fichier invalide.": "Invalid file name.",
  "Envoi inconnu : recommence.": "Unknown upload: start again.",
  "Taille du morceau manquante.": "Chunk size missing.",
  "Morceau trop gros.": "Chunk too large.",
  "Morceau hors séquence.": "Chunk out of sequence.",
  "La vidéo envoyée ne correspond pas à celle annoncée : recommence.": "The uploaded video doesn't match the announced one: start again.",
  "Plus de tokens IA : styles des variantes tirés au hasard dans les règles, captions non reformulées. Recharge dans « Plan & tokens ».":
    "Out of AI tokens: variant styles drawn at random within the rules, captions not rewritten. Top up in “Plan & tokens”.",
  "L'IA n'a pas pu reformuler certaines captions : le texte d'origine est gardé.": "The AI couldn't rewrite some captions: the original text is kept.",
  "Quota atteint.": "Quota reached.",
  "Préparation des vidéos…": "Preparing the videos…",
  "Création des variantes…": "Creating the variants…",
  "Annulation…": "Cancelling…",
  "Série introuvable.": "Series not found.",
  "Préparation du son…": "Preparing the sound…",
  "Aucune vidéo à télécharger.": "No video to download.",
  "Une conversion est déjà en cours : attends qu'elle se termine.": "A conversion is already running: wait for it to finish.",
  "Une vidéo a expiré (gardée 2 h après la fin de la série) : relance la série.": "A video has expired (kept 2 h after the series finished): launch the series again.",
  "La conversion a échoué : réessaie.": "The conversion failed: try again.",
  "Copie du son impossible.": "Couldn't copy the sound.",
  "Le son ajouté est introuvable sur le serveur : il va être renvoyé.": "The added sound is missing on the server: it will be sent again.",
  "Lancement des montages…": "Starting the edits…",
  "Copie de la vidéo impossible.": "Couldn't copy the video.",
  "Le lancement a échoué : réessaie.": "The launch failed: try again.",
  "1 template n'a aucun texte : une seule version (les variantes changent le style des textes), une seule vidéo comptée.":
    "1 template has no text: a single version (variants change the text style), a single video counted.",
  "Lisibilité : contour ajouté sur 1 texte peu contrasté avec l'image.": "Readability: outline added to 1 text with low contrast against the image.",
  "1 vidéo sans voix détectée : pas de sous-titres dessus.": "1 video with no voice detected: no subtitles on it.",
};

// Messages avec des nombres ou des noms dedans.
const PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^(\d+) vidéos maximum par lancement \((\d+) montages × (\d+) variantes = (\d+)\) : baisse les variantes ou décoche des cases\.$/,
    (_, max, j, v, n) => `${max} videos max per launch (${j} edits × ${v} variants = ${n}): lower the variants or untick some boxes.`],
  [/^Template introuvable \((.*)\)\.$/, (_, id) => `Template not found (${id}).`],
  [/^Vidéo (\d+) introuvable sur le serveur : elle va être renvoyée\.$/, (_, n) => `Video ${n} not found on the server: it will be sent again.`],
  [/^Préparation des vidéos \((\d+) \/ (\d+)\)…$/, (_, a, b) => `Preparing the videos (${a} / ${b})…`],
  [/^Vidéo (\d+) illisible\.$/, (_, n) => `Video ${n} is unreadable.`],
  [/^Le son ajouté à la vidéo (\d+) est illisible : essaie un MP3 ou un M4A\.$/, (_, n) => `The sound added to video ${n} can't be read: try an MP3 or M4A.`],
  [/^Vidéo (\d+) trop longue \((.*)\) : Fast Edit monte des vidéos de (\d+) s maximum\. Coupe-la puis réessaie\.$/,
    (_, n, d, max) => `Video ${n} is too long (${d}): Fast Edit edits videos of ${max} s max. Trim it and try again.`],
  [/^(\d+) templates n'ont aucun texte : .*$/, (_, n) => `${n} templates have no text: a single version each (variants change the text style), a single video counted.`],
  [/^Lisibilité : contour ajouté sur (\d+) textes peu contrastés avec l'image\.$/, (_, n) => `Readability: outline added to ${n} texts with low contrast against the image.`],
  [/^(\d+) vidéos sans voix détectée : pas de sous-titres dessus\.$/, (_, n) => `${n} videos with no voice detected: no subtitles on them.`],
];

/** Traduit un message français dans une langue donnée. */
export function feMsg(lang: FeLang, fr: string): string {
  if (lang === "fr") return fr;
  if (EN[fr]) return EN[fr];
  for (const [re, f] of PATTERNS) {
    const m = fr.match(re);
    if (m) return f(...m);
  }
  return fr;
}

/** Langue du dashboard (cookie miroir duupflow_ui_lang), sinon celle du site. */
export async function feLang(): Promise<FeLang> {
  try {
    const ui = (await cookies()).get("duupflow_ui_lang")?.value;
    if (ui === "fr" || ui === "en") return ui;
  } catch { /* hors requête */ }
  return (await getServerLocale()) === "fr" ? "fr" : "en";
}

/** Traduit un message dans la langue de la requête en cours. */
export async function feT(fr: string): Promise<string> {
  return feMsg(await feLang(), fr);
}
