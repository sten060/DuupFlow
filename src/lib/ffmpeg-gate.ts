// LE GUICHET UNIQUE de tous les ffmpeg LOURDS du serveur.
//
// Pourquoi : le 03/12/2026, les rendus de l'Éditeur IA mouraient en 1–6 s sur
// « Resource temporarily unavailable » (EAGAIN). Une vingtaine d'endroits
// lançaient ffmpeg chacun à sa façon ; la plupart laissaient ffmpeg ouvrir un
// fil par cœur VU (48 sur Railway) pour le décodeur, le graphe de filtres et
// l'encodeur — et aucun plafond ne comptait le NOMBRE de ffmpeg en vol (une
// seule analyse de référence en lançait ~30 d'un coup). Le conteneur finissait
// par refuser de créer des fils, et tout le monde échouait en même temps.
//
// Deux règles, appliquées d'office à tout ffmpeg qui fait du vrai travail :
//   1. FILS BORNÉS — capFfmpegThreads() injecte -threads (décodeur + encodeur),
//      -filter_threads/-filter_complex_threads et pools= pour x265, SAUF là où
//      l'appelant a déjà fixé sa propre valeur (la duplication règle les siens).
//   2. NOMBRE DE PROCESS BORNÉ — acquireFfmpegProc() : au-delà de
//      FFMPEG_MAX_PROCS ffmpeg lourds simultanés, les suivants ATTENDENT leur
//      tour (file d'attente, ordre d'arrivée) au lieu d'échouer.
//
// Les simples sondes (`ffmpeg -i fichier`, 1 fil, < 1 s) ne passent PAS par la
// file : elles doivent rester instantanées (cf. lib/ffmpeg-probe).
//
// Complémentaire de lib/cpu-budget : cpu-budget compte les TRAVAUX (une
// duplication, un rendu), ce guichet compte les PROCESS ffmpeg réels — y
// compris ceux des analyses, aperçus et vérifications qui n'avaient aucun
// plafond. Pas d'interblocage : un créneau process n'est tenu que pendant la
// vie d'UN process, et on n'en demande jamais un second en le tenant.

import { spawn } from "child_process";
import { deprioritize, isHeavyFfmpegArgs } from "@/lib/cpu-budget";

const envInt = (name: string, def: number) => {
  const n = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : def;
};

/** Fils par ffmpeg quand l'appelant n'a rien précisé. */
export const FFMPEG_THREADS = envInt("FFMPEG_THREADS", envInt("AI_EDITOR_FFMPEG_THREADS", 4));
/** Nombre max de ffmpeg lourds en même temps sur tout le serveur. */
export const FFMPEG_MAX_PROCS = envInt("FFMPEG_MAX_PROCS", 16);

// ── Règle 1 : fils bornés ───────────────────────────────────────────────────

/**
 * Renvoie une copie de `args` où chaque étage de ffmpeg a un nombre de fils
 * borné. Idempotent, et ne remplace JAMAIS une valeur déjà fixée par l'appelant.
 */
export function capFfmpegThreads(args: string[], threads = FFMPEG_THREADS): string[] {
  const t = String(Math.max(1, threads));
  const out: string[] = [];
  // Graphe de filtres : options GLOBALES, placées en tête.
  if (!args.includes("-filter_threads")) out.push("-filter_threads", t);
  if (!args.includes("-filter_complex_threads")) out.push("-filter_complex_threads", t);

  const lastInput = args.lastIndexOf("-i");
  // Le dernier argument est le fichier de SORTIE… sauf pour une simple lecture
  // (`… -i fichier`), où il suit `-i` : y glisser des options d'encodeur
  // casserait la commande.
  const lastIsOutput = args.length >= 2 && args[args.length - 2] !== "-i";
  // L'appelant a-t-il déjà réglé l'encodeur (un -threads après la dernière entrée) ?
  const encoderSet = args.slice(lastInput + 2).includes("-threads");

  // Début du groupe d'options de l'entrée courante (après le -i précédent).
  let groupStart = 0;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "-i") {
      // Décodeur : -threads avant CHAQUE entrée, sauf s'il y en a déjà un dans son groupe.
      if (!args.slice(groupStart, i).includes("-threads")) out.push("-threads", t);
      groupStart = i + 2;
    }
    if (lastIsOutput && i === args.length - 1) {
      if (!encoderSet) out.push("-threads", t);
      // x265 ignore -threads : il a son propre pool, dimensionné sur les cœurs vus.
      if (args.includes("libx265") && !args.some((a) => /(^|:)pools=/.test(a))) {
        const k = out.lastIndexOf("-x265-params");
        if (k !== -1) out[k + 1] = `${out[k + 1]}:pools=${t}`;
        else out.push("-x265-params", `pools=${t}`);
      }
    }
    out.push(args[i]);
  }
  return out;
}

// ── Règle 2 : nombre de process borné (file d'attente) ──────────────────────

// Sur globalThis : en dev, Next recharge les modules — sans ça, chaque
// rechargement créerait un compteur neuf et le plafond ne vaudrait plus rien.
type GateState = { active: number; waiters: Array<() => void> };
const G = globalThis as unknown as { __duupFfmpegGate?: GateState };
const state: GateState = (G.__duupFfmpegGate ??= { active: 0, waiters: [] });

/**
 * Attend une place parmi les FFMPEG_MAX_PROCS ffmpeg lourds autorisés.
 * Renvoie une fonction `release` (sans effet si appelée deux fois).
 * Si `signal` s'annule PENDANT l'attente → sort de la file et rejette "stopped".
 */
export async function acquireFfmpegProc(signal?: AbortSignal): Promise<() => void> {
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const next = state.waiters.shift();
    if (next) next(); // la place passe directement au suivant
    else state.active = Math.max(0, state.active - 1);
  };
  if (state.waiters.length === 0 && state.active < FFMPEG_MAX_PROCS) {
    state.active++;
    return release;
  }
  if (signal?.aborted) throw new Error("stopped");
  await new Promise<void>((resolve, reject) => {
    const grant = () => { signal?.removeEventListener("abort", onAbort); resolve(); };
    const onAbort = () => {
      const idx = state.waiters.indexOf(grant);
      if (idx !== -1) state.waiters.splice(idx, 1);
      reject(new Error("stopped"));
    };
    state.waiters.push(grant);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  return release;
}

export function ffmpegGateStats() {
  return { active: state.active, max: FFMPEG_MAX_PROCS, waiting: state.waiters.length, threads: FFMPEG_THREADS };
}

// ── Lanceur complet ─────────────────────────────────────────────────────────

export type GatedRunOptions = {
  /** Durée max d'exécution (le temps d'attente dans la file n'est PAS compté). */
  timeoutMs?: number;
  /** Taille max de stderr conservée (on garde la fin). */
  maxStderrBytes?: number;
  /** Annulation : retire de la file, ou tue le process en cours (SIGKILL). */
  signal?: AbortSignal;
  /** Fils par étage (défaut FFMPEG_THREADS). */
  threads?: number;
};

/** Erreur de lancement (binaire introuvable…) — distincte d'un code de sortie ≠ 0. */
export class FfmpegSpawnError extends Error {}
export class FfmpegTimeoutError extends Error {}
export class FfmpegAbortError extends Error {}

/**
 * Lance ffmpeg en respectant les deux règles du guichet si la commande est
 * lourde ; une simple sonde part immédiatement, sans file ni bridage.
 * Résout { code, stderr } ; rejette sur timeout, annulation ou binaire absent.
 */
export async function runGatedFfmpeg(
  bin: string,
  rawArgs: string[],
  opts: GatedRunOptions = {},
): Promise<{ code: number; stderr: string }> {
  const { timeoutMs = 10 * 60 * 1000, maxStderrBytes = 64_000, signal, threads } = opts;
  if (signal?.aborted) throw new FfmpegAbortError("rendu annulé");
  const heavy = isHeavyFfmpegArgs(rawArgs);
  const args = heavy ? capFfmpegThreads(rawArgs, threads) : rawArgs;
  let release: () => void = () => {};
  if (heavy) {
    try { release = await acquireFfmpegProc(signal); }
    catch { throw new FfmpegAbortError("rendu annulé"); }
  }
  try {
    return await new Promise((resolve, reject) => {
      const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
      // Travail lourd → priorité basse : sondes et requêtes HTTP passent devant.
      if (heavy) deprioritize(p);
      let stderr = "";
      const onAbort = () => {
        clearTimeout(timer);
        p.kill("SIGKILL");
        reject(new FfmpegAbortError("rendu annulé"));
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      const timer = setTimeout(() => {
        p.kill("SIGKILL");
        reject(new FfmpegTimeoutError(`ffmpeg timeout après ${Math.round(timeoutMs / 1000)}s`));
      }, timeoutMs);
      p.stderr.on("data", (d) => {
        stderr += String(d);
        if (stderr.length > maxStderrBytes) stderr = stderr.slice(-Math.floor(maxStderrBytes / 2));
      });
      p.on("error", (err) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        reject(new FfmpegSpawnError(`ffmpeg introuvable : ${err.message}`));
      });
      p.on("close", (code) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        resolve({ code: code ?? -1, stderr });
      });
    });
  } finally {
    // Libéré à la FIN du process (close/error), ou dès le kill sur timeout/abort.
    release();
  }
}
