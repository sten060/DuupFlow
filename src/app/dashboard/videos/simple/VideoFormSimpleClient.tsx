// src/app/dashboard/videos/simple/VideoFormSimpleClient.tsx
"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Dropzone from "../../Dropzone";
import DriveImportButton from "@/app/dashboard/components/DriveImportButton";
import InfoTooltip from "@/app/dashboard/components/InfoTooltip";
import CountrySelect from "@/app/dashboard/components/CountrySelect";
import { setJob, addCompletedFile, removeJob, subscribe, snapshot } from "../jobStore";
import { saveActiveJob, removeActiveJob } from "../videoJobResume";
import { uploadWithProgress } from "@/lib/uploadWithProgress";
import { saveSettings, loadSettings } from "@/lib/formMemory";
import WorkspacePresetBar from "../../components/WorkspacePresetBar";

type VideoSimpleSettings = {
  count?: number; packs?: string[]; flip?: boolean; reverse?: boolean; country?: string; iphoneMeta?: boolean;
  watermark?: boolean; removeAi?: boolean; shake?: boolean; motionMode?: "doux" | "fort"; motionDynamicMode?: "doux" | "fort";
  rotation?: { enabled?: boolean; min?: number; max?: number };
  dims?: { enabled?: boolean; w?: number; h?: number };
  /** Captions et sous-titres (beta). */
  texts?: unknown;
};
import { pushNotification } from "../../components/notificationStore";
import InterruptedRecovery from "../InterruptedRecovery";
import { ModuleHelp } from "../../components/ModuleHelp";
import TutorialVideoButton from "../../components/TutorialVideoButton";
import { useTranslation } from "@/lib/i18n/context";
import { probeVideoFile } from "@/lib/video/probe";
import LimitReachedModal from "@/app/dashboard/components/LimitReachedModal";
import { claimHandoff, fetchHandoffFiles } from "@/lib/account/handoff";
import QuotaWarningModal from "@/app/dashboard/components/QuotaWarningModal";
import UpgradePlanModal from "@/app/dashboard/components/UpgradePlanModal";
import TrialCreditsPill from "@/app/dashboard/components/TrialCreditsPill";
import { usePlanGate } from "../../components/PlanGate";
import { hasProFeatures } from "@/lib/plans";
import { CaptionsPanel, SubtitlesPanel, type PerVideoCtl } from "./TextOverlaySection";
import SimpleTemplates from "./SimpleTemplates";
import { DEFAULT_TEXT_OVERLAY, normalizeTextOverlay, type TextOverlayConfig } from "@/lib/text-overlay-config";

function ProgressBar({ percent, label }: { percent: number; label?: string }) {
  const { t } = useTranslation();
  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs text-[var(--app-text-muted)]">
        <span>{label ?? t("vid.progress.label")}</span>
        <span>{percent}%</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-[var(--app-surface-2)] overflow-hidden">
        <div className="h-2.5 rounded-full bg-indigo-500 shadow-[0_0_18px_rgba(99,102,241,.6)] transition-[width]" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function GlowCard({
  title,
  right,
  children,
  dense = false,
}: {
  title?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  dense?: boolean;
}) {
  return (
    <section
      className={[
        "relative rounded-2xl border border-[var(--app-border)]",
        "bg-[var(--app-surface)] backdrop-blur-xl",
        dense ? "p-3" : "p-5",
      ].join(" ")}
    >
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between">
          {title ? <h3 className="text-sm font-medium leading-none text-[var(--app-text)]">{title}</h3> : <span />}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="inline-flex cursor-pointer select-none items-center gap-3 text-sm">
      <span className={["relative inline-flex h-5 w-9 items-center rounded-full border transition", checked ? "bg-indigo-500 border-transparent" : "bg-[var(--app-surface-2)] border-[var(--app-border-strong)]"].join(" ")}>
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only" />
        <span className={["absolute left-0.5 top-0.5 h-4 w-4 rounded-full transition", checked ? "translate-x-4 bg-sky-400 shadow-[0_0_10px_rgba(99,179,237,.9)]" : "bg-[var(--app-text-muted)]"].join(" ")} />
      </span>
      <span className="text-[var(--app-text)]">{label}</span>
    </label>
  );
}

/**
 * Bloc repliable — packs et options.
 *
 * L'en-tête est un vrai bouton pleine largeur : un titre, une phrase qui dit ce
 * qu'il y a dedans, le nombre de réglages actifs, et surtout le mot
 * « Afficher » / « Masquer » à côté du chevron. Un chevron seul au bout d'une
 * ligne ne se voit pas : quelqu'un qui découvre la page ne devine pas qu'il
 * peut cliquer, et croit la section vide.
 */
function BetaBadge({ label }: { label: string }) {
  return <span className="rounded-full border border-fuchsia-400/40 bg-fuchsia-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-fuchsia-500">{label}</span>;
}

function ProBadge({ label }: { label: string }) {
  return <span className="rounded-full border border-indigo-400/40 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-indigo-500">{label}</span>;
}

/** Captions & sous-titres réservés aux plans Pro et Agence : à la place du panneau. */
function TextsProLock({ onPlans }: { onPlans: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-indigo-400/25 bg-indigo-500/[0.06] p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-500">
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 1 1 8 0v4" /></svg>
        </span>
        <div>
          <p className="text-sm font-semibold text-[var(--app-text)]">{t("textOverlay.proLockTitle")}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--app-text-muted)]">{t("textOverlay.proLockBody")}</p>
        </div>
      </div>
      <button type="button" onClick={onPlans} className="shrink-0 rounded-xl px-4 py-2 text-xs font-semibold text-white transition hover:brightness-110" style={{ background: "linear-gradient(180deg,#6366F1,#4F46E5)" }}>
        {t("textOverlay.proLockCta")}
      </button>
    </div>
  );
}

function Section({
  title,
  hint,
  count,
  open,
  onToggle,
  tourId,
  badge,
  children,
}: {
  title: string;
  hint: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  tourId?: string;
  /** Pastille à côté du titre (ex. « Beta »). */
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div data-tour-id={tourId}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        // Pas d'encadré : deux gros blocs pour deux titres, c'était du bruit.
        // Un titre, un filet, et le mot qui dit quoi faire.
        className="group flex w-full items-baseline justify-between gap-3 border-b border-[var(--app-border)] pb-2 text-left"
      >
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="text-sm font-semibold text-[var(--app-text)]">{title}</span>
          {badge}
          {count > 0 && (
            <span className="rounded-full bg-indigo-500/15 px-1.5 py-0.5 text-[11px] font-bold text-indigo-300">{count}</span>
          )}
          <span className="hidden truncate text-[12px] text-[var(--app-text-faint)] sm:inline">{hint}</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold text-indigo-400 transition group-hover:text-indigo-300">
          {open ? t("dashboard.videosSimple.hide") : t("dashboard.videosSimple.show")}
          <svg
            viewBox="0 0 24 24"
            className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`}
            fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
          >
            <path d="m6 9 6 6 6-6" />
          </svg>
        </span>
      </button>
      {/* Masqué en CSS et non démonté : un <select> démonté perdrait sa valeur,
          et le formulaire posterait un réglage vide. Ouverte, la section a son
          propre encadré : sans lui, les sections dépliées se lisaient comme un
          seul long bloc (retour Sten, 17/11). */}
      <div className={open ? "mb-2 mt-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]" : "hidden"}>{children}</div>
    </div>
  );
}

/**
 * Une option = une ligne au même gabarit, posée dans une grille.
 *
 * Avant, les cinq interrupteurs et le menu pays vivaient dans un même
 * `flex-wrap` : chaque étiquette ayant sa longueur, les colonnes ne tombaient
 * jamais au même endroit, le menu pays s'intercalait au milieu de la rangée et
 * le « i » de la dernière option se retrouvait seul à la ligne suivante.
 */
function OptionLine({
  checked,
  onChange,
  label,
  help,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  /** Explication sous le « i ». Absente quand l'étiquette se suffit. */
  help?: React.ReactNode;
}) {
  return (
    <div className="flex items-center rounded-lg px-2.5 py-2.5 transition hover:bg-[var(--app-surface-2)]">
      <Toggle checked={checked} onChange={onChange} label={label} />
      {help ? <InfoTooltip>{help}</InfoTooltip> : null}
    </div>
  );
}

function SubmitWithProgress({ pending }: { pending: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-4">
      <button
        type="submit"
        data-tour-id="video-submit"
        disabled={pending}
        className={[
          "inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold transition-all",
          pending ? "duup-btn text-[var(--app-text-muted)] cursor-not-allowed" : "text-white",
        ].join(" ")}
        style={pending ? undefined : {
          // Dégradé + liseré clair en haut + ombre teintée : le bouton est posé
          // sur la page, il n'y est pas imprimé.
          background: "linear-gradient(180deg,#6366F1,#4F46E5 55%,#4338CA)",
          boxShadow: "0 10px 24px -12px rgba(79,70,229,0.85), inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(0,0,0,0.25)",
        }}
      >
        {pending ? t("dashboard.videosSimple.duplicating") : t("dashboard.videosSimple.duplicateButton")}
      </button>
    </div>
  );
}

/* ---------- Packs ---------- */
type PackKey =
  | "metadata"
  | "metadata_technical"
  | "pixel_magic"
  | "audio"
  | "motion"
  | "motion_dynamic"
  | "visual";

// Labels, hints and help text live in the i18n dictionaries
// (dashboard.videosSimple.packs.*) so they follow the user's EN/FR choice
// instead of being hard-coded in French.
const NO_VISUAL_PACKS: PackKey[] = ["metadata", "metadata_technical", "pixel_magic", "audio"];
// « Mouvement poussé » a fusionné dans « Mouvement » : c'est sa pastille
// « Fort ». Un pack de moins à comprendre pour le même éventail de réglages.
const VISUAL_PACKS: PackKey[] = ["motion", "motion_dynamic", "visual"];

/**
 * INTENSITÉ — trois réglages tout faits.
 *
 * Sept packs cumulables, c'est sept décisions à prendre avant la première
 * duplication, sans savoir ce que chacun fait. La plupart des gens veulent
 * dire « discret » ou « à fond », pas composer une recette.
 *
 * Les trois niveaux s'emboîtent : chacun reprend le précédent et pousse plus
 * loin. Et même le plus léger touche aux pixels (`pixel_magic`) — se contenter
 * des métadonnées laisse l'image intacte, donc parfaitement reconnaissable,
 * ce qui est exactement ce qui faisait repérer les copies.
 */
type Intensite = "light" | "balanced" | "strong";

/** `watermark` sort des packs : c'est l'option « Watermark » de la section
 *  Options. Un préréglage la pilote donc aussi — et l'infobulle le dit. */
type Preset = { packs: PackKey[]; motion: "doux" | "fort"; motionDynamic: "doux" | "fort"; watermark: boolean };

const PRESETS: Record<Intensite, Preset> = {
  // Identité du fichier, son, grain, et un recadrage doux : invisible à l'œil.
  light: {
    packs: ["metadata", "metadata_technical", "audio", "pixel_magic", "motion"],
    motion: "doux", motionDynamic: "doux", watermark: false,
  },
  // Le conseillé : la retouche colorimétrique et le filigrane en plus.
  balanced: {
    packs: ["metadata", "metadata_technical", "audio", "pixel_magic", "motion", "visual"],
    motion: "doux", motionDynamic: "doux", watermark: true,
  },
  // Tout. Le mouvement passe en fort, mais la chorégraphie reste douce :
  // les deux à fond se cumulent et la vidéo devient inregardable.
  strong: {
    packs: ["metadata", "metadata_technical", "audio", "pixel_magic", "motion", "motion_dynamic", "visual"],
    motion: "fort", motionDynamic: "doux", watermark: true,
  },
};

const INTENSITES: Intensite[] = ["light", "balanced", "strong"];

function PackCard({
  name,
  label,
  hint,
  help,
  selected,
  onToggle,
  extra,
}: {
  name: PackKey;
  label: string;
  hint: string;
  help: string;
  selected: boolean;
  onToggle: (n: PackKey) => void;
  /** Réglage propre au pack, affiché DANS la carte une fois celle-ci cochée. */
  extra?: React.ReactNode;
}) {
  // La carte est un <div> et non un <button> : un bouton ne peut pas en contenir
  // un autre, or le réglage d'intensité en est un.
  return (
    <div
      className={[
        "duup-glass group rounded-xl",
        selected ? "duup-choix--on" : "",
      ].join(" ")}
    >
      {/* Le réglage se place À CÔTÉ du texte, pas dessous : la carte garde la
          même hauteur qu'elle soit cochée ou non, donc la grille ne saute pas. */}
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onToggle(name)} className="min-w-0 flex-1 px-3.5 py-2.5 text-left">
          <div className="inline-flex items-center gap-2 text-[13px] leading-snug text-[var(--app-text)]">
            {/* Une vraie case : la couleur de fond dit « coché » de loin, la
                case le confirme de près. */}
            <span
              aria-hidden
              className={[
                "grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[5px] border transition",
                selected
                  ? "border-transparent bg-indigo-500 text-white"
                  : "border-[var(--app-border-strong)] bg-transparent text-transparent",
              ].join(" ")}
            >
              <svg viewBox="0 0 24 24" className="h-[11px] w-[11px]" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </span>
            <span className={selected ? "font-semibold" : "font-medium"}>{label}</span>
            <InfoTooltip><span className="whitespace-pre-line">{help}</span></InfoTooltip>
          </div>
          <div className="ml-[23px] text-[11px] leading-snug text-[var(--app-text-faint)] mt-1">{hint}</div>
        </button>
        {selected && extra ? <div className="shrink-0 pr-3">{extra}</div> : null}
      </div>
    </div>
  );
}

/** Sélecteur « Doux / Fort » de l'intensité du pack Mouvement avancé. */
function IntensitySwitch({ value, onChange, labels }: { value: "doux" | "fort"; onChange: (v: "doux" | "fort") => void; labels: { doux: string; fort: string } }) {
  return (
    <div className="inline-flex rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-surface)] p-0.5">
      {(["doux", "fort"] as const).map((v) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={[
            "rounded-md px-2.5 py-1 text-[11px] font-medium transition",
            value === v ? "bg-sky-500 text-white" : "text-[var(--app-text-muted)] hover:text-[var(--app-text)]",
          ].join(" ")}
        >
          {labels[v]}
        </button>
      ))}
    </div>
  );
}

/* ---------- Helpers ---------- */
// getVideoDuration replaced by probeVideoFile() from @/lib/video/probe.ts.
// The shared helper also reports whether the browser could decode the file,
// but we INTENTIONALLY do not act on that flag — iPhone HEVC videos fail to
// load in <video> on Chrome/Firefox yet are valid server-side.

/* ---------- Composant principal (SIMPLE) ---------- */
export default function VideoFormSimpleClient() {
  const { t } = useTranslation();
  const router = useRouter();
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [progressMsg, setProgressMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [limitPlan, setLimitPlan] = useState<"free" | "starter" | "solo" | null>(null);
  const [quotaWarn, setQuotaWarn] = useState<{ current: number; limit: number; plan: "free" | "starter" | "solo" } | null>(null);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const dzAddRef = useRef<((files: File[]) => void) | null>(null);

  // Vidéos envoyées depuis le module Scraper : on les récupère côté serveur et
  // on les dépose dans la dropzone — même point d'entrée que l'import Drive.
  useEffect(() => {
    const pending = claimHandoff();
    if (pending.length === 0) return;
    // Volontairement NON annulable : la remise est déjà consommée, et le cycle
    // monte/démonte/remonte de StrictMode (dev) annulerait l'injection sans que
    // personne ne puisse la rejouer. claimHandoff() garantit l'unicité.
    void (async () => {
      const files = await fetchHandoffFiles(pending);
      if (files.length === 0) return;
      // La dropzone publie son `addFilesRef` à son propre montage : on lui
      // laisse quelques ticks si elle n'est pas encore prête.
      for (let i = 0; i < 20 && !dzAddRef.current; i++) {
        await new Promise((r) => setTimeout(r, 100));
      }
      dzAddRef.current?.(files);
    })();
  }, []);

  const [interruptedJobId, setInterruptedJobId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({
    metadata: false,
    metadata_technical: false,
    pixel_magic: false,
    audio: false,
    motion: false,
    // ⚠️ Présent dès le départ : sans cette clé, le pack était invisible pour
    // la restauration des réglages ET pour les préréglages.
    motion_dynamic: false,
    visual: false,
  });
  const packsSelected = useMemo(() => Object.entries(selected).filter(([, v]) => v).map(([k]) => k), [selected]);

  const [flip, setFlip] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [country, setCountry] = useState("");
  const [iphoneMeta, setIphoneMeta] = useState(false);
  const [simpleWm, setSimpleWm] = useState(false); // watermark aléatoire par copie
  const [removeAi, setRemoveAi] = useState(false); // ex-module « Détection IA »
  const [optionsOuvertes, setOptionsOuvertes] = useState(false);
  // Bloc « Textes » (beta) : replié par défaut ; les fichiers déposés
  // alimentent son aperçu en direct.
  const [captionsOuvertes, setCaptionsOuvertes] = useState(false);
  const [sousTitresOuverts, setSousTitresOuverts] = useState(false);
  const [dzFiles, setDzFiles] = useState<File[]>([]);
  // Captions + sous-titres (beta) : un seul réglage, partagé par les deux blocs
  // et l'aperçu (copie affichée), enregistré avec « Mes réglages ».
  const [texts, setTexts] = useState<TextOverlayConfig>(DEFAULT_TEXT_OVERLAY);
  const [previewCopy, setPreviewCopy] = useState(0);
  // Captions & sous-titres : plans Pro et Agence seulement (le serveur revérifie).
  const { guard: planGuard, plan: gatePlan, openPlans } = usePlanGate();
  const canTexts = hasProFeatures(gatePlan);
  const textsActive = canTexts && ((texts.caption.enabled && !!texts.caption.text.trim()) || texts.subtitles.enabled);

  // Réglages VIDÉO PAR VIDÉO : une vidéo « validée » garde SES réglages de
  // textes ; les autres prennent les réglages affichés au lancement.
  // Clé = nom + taille + date du fichier (stable tant qu'il reste déposé).
  const videoKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;
  const videos = useMemo(() => dzFiles.filter((f) => f.type.startsWith("video") || /\.(mp4|mov|m4v|webm)$/i.test(f.name)), [dzFiles]);
  const [perVideo, setPerVideo] = useState<Record<string, TextOverlayConfig>>({});
  const [videoIdx, setVideoIdx] = useState(0);
  const [previewDur, setPreviewDur] = useState<number | null>(null);
  const pv: PerVideoCtl = {
    duration: previewDur,
    setDuration: setPreviewDur,
    videos,
    index: Math.min(videoIdx, Math.max(0, videos.length - 1)),
    setIndex: setVideoIdx,
    validated: videos.map((f) => perVideo[videoKey(f)] ?? null),
    validate: (kind) => {
      const i = Math.min(videoIdx, Math.max(0, videos.length - 1));
      const f = videos[i];
      if (!f) return;
      const cfg: TextOverlayConfig = kind === "noCaption" ? { ...texts, caption: { ...texts.caption, enabled: false } }
        : kind === "noSubtitles" ? { ...texts, subtitles: { ...texts.subtitles, enabled: false } }
        : texts;
      const next = { ...perVideo, [videoKey(f)]: cfg };
      setPerVideo(next);
      // Vidéo suivante non validée (en repartant du début si besoin).
      for (let k = 1; k <= videos.length; k++) {
        const j = (i + k) % videos.length;
        if (!next[videoKey(videos[j])]) { setVideoIdx(j); return; }
      }
    },
    load: (i) => {
      const cfg = videos[i] ? perVideo[videoKey(videos[i])] : null;
      if (cfg) { setTexts(cfg); setPreviewCopy(0); }
      setVideoIdx(i);
    },
    unvalidate: (i) => {
      if (!videos[i]) return;
      setPerVideo((m) => { const n = { ...m }; delete n[videoKey(videos[i])]; return n; });
    },
    sameForAll: () => setPerVideo({}),
  };
  const [packsOuverts, setPacksOuverts] = useState(false);

  const [rotEnabled, setRotEnabled] = useState(false);
  const [rotMin, setRotMin] = useState(-5);
  const [rotMax, setRotMax] = useState(5);

  // Tremblement : sorti du pack « Mouvement avancé » pour devenir une option
  // qu'on peut cocher seule, ou en plus de n'importe quel pack.
  const [shake, setShake] = useState(false);
  // Intensité du pack « Mouvement avancé ». « fort » = le comportement d'origine,
  // donc rien ne change pour qui ne touche pas au réglage.
  const [motionDynamicMode, setMotionDynamicMode] = useState<"doux" | "fort">("fort");
  // Mouvement : « doux » = l'ancien pack Mouvement, « fort » = l'ancien pack
  // Mouvement poussé. Par défaut doux, pour que rien ne change chez qui cochait
  // simplement « Mouvement ».
  const [motionMode, setMotionMode] = useState<"doux" | "fort">("doux");
  const [dimEnabled, setDimEnabled] = useState(false);
  const [dimW, setDimW] = useState(1.0);
  const [dimH, setDimH] = useState(1.0);

  const singlesJSON = JSON.stringify({
    flip,
    reverse,
    shake,
    motionMode,
    motionDynamicMode,
    rotation: { enabled: rotEnabled, min_deg: rotMin, max_deg: rotMax },
    dims: { enabled: dimEnabled, w_factor: dimW, h_factor: dimH },
  });

  // Applique des réglages au formulaire : « derniers réglages » du navigateur,
  // ou réglages enregistrés pour le créateur actif (WorkspacePresetBar) — ces
  // derniers portent aussi l'intensité (mouvement, rotation, dimensions…).
  function applyVideoSimpleSettings(s: VideoSimpleSettings | null) {
    if (!s) return;
    if (Array.isArray(s.packs)) {
      setSelected((prev) => {
        const next = { ...prev };
        for (const k of Object.keys(next)) next[k] = s.packs!.includes(k);
        return next;
      });
    }
    if (typeof s.flip === "boolean") setFlip(s.flip);
    if (typeof s.reverse === "boolean") setReverse(s.reverse);
    if (typeof s.country === "string") setCountry(s.country);
    if (typeof s.iphoneMeta === "boolean") setIphoneMeta(s.iphoneMeta);
    if (typeof s.count === "number" && formRef.current) {
      const el = formRef.current.elements.namedItem("count");
      if (el instanceof HTMLInputElement) el.value = String(s.count);
    }
    if (typeof s.watermark === "boolean") setSimpleWm(s.watermark);
    if (typeof s.removeAi === "boolean") setRemoveAi(s.removeAi);
    if (typeof s.shake === "boolean") setShake(s.shake);
    if (s.motionMode === "doux" || s.motionMode === "fort") setMotionMode(s.motionMode);
    if (s.motionDynamicMode === "doux" || s.motionDynamicMode === "fort") setMotionDynamicMode(s.motionDynamicMode);
    if (s.rotation && typeof s.rotation === "object") {
      if (typeof s.rotation.enabled === "boolean") setRotEnabled(s.rotation.enabled);
      if (typeof s.rotation.min === "number") setRotMin(s.rotation.min);
      if (typeof s.rotation.max === "number") setRotMax(s.rotation.max);
    }
    if (s.dims && typeof s.dims === "object") {
      if (typeof s.dims.enabled === "boolean") setDimEnabled(s.dims.enabled);
      if (typeof s.dims.w === "number") setDimW(s.dims.w);
      if (typeof s.dims.h === "number") setDimH(s.dims.h);
    }
    if (s.texts && typeof s.texts === "object") {
      const tx = normalizeTextOverlay(s.texts);
      setTexts(tx);
      setPreviewCopy(0);
      // Un bloc actif dans les réglages appliqués s'ouvre : on voit ce qui part.
      if (tx.caption.enabled) setCaptionsOuvertes(true);
      if (tx.subtitles.enabled) setSousTitresOuverts(true);
    }
  }

  /** Les réglages actuels, intensité comprise — ce qu'on enregistre pour un créateur. */
  function snapshotVideoSimpleSettings(): VideoSimpleSettings {
    let count = 1;
    // `typeof` d'abord : appelé aussi pendant le rendu serveur (état
    // d'ouverture gardé pour « Reset »), où HTMLInputElement n'existe pas.
    const el = formRef.current?.elements.namedItem("count");
    if (typeof HTMLInputElement !== "undefined" && el instanceof HTMLInputElement) count = Math.max(1, Number(el.value) || 1);
    return {
      count,
      packs: packsSelected,
      flip, reverse, country, iphoneMeta,
      watermark: simpleWm,
      removeAi,
      shake, motionMode, motionDynamicMode,
      rotation: { enabled: rotEnabled, min: rotMin, max: rotMax },
      dims: { enabled: dimEnabled, w: dimW, h: dimH },
      texts,
    };
  }

  // Restore the user's last-used settings (remembered per module).
  useEffect(() => {
    applyVideoSimpleSettings(loadSettings<VideoSimpleSettings>("videoSimple"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Plan gratuit : fenêtre « ce module nécessite un plan » (src/lib/free-plan.ts).
    if (!planGuard("video_duplication")) return;
    setProcessing(true);
    setErrorMsg(null);
    setProgress(0);
    setProgressMsg(t("dashboard.videosSimple.preparing"));

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    // Register job in global store so progress persists across page navigation
    const jobId = Math.random().toString(36).slice(2, 8);
    let keepResume = false;     // keep the resume marker if the job ends interrupted (recoverable)
    setInterruptedJobId(null);  // clear any previous recovery panel
    setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: t("dashboard.videosSimple.preparing"), status: "running", ctrl });

    try {
      const rawForm = new FormData(e.currentTarget);
      const uploadedFiles = rawForm.getAll("files") as File[];
      // Remember these settings for next time.
      saveSettings("videoSimple", {
        count: Math.max(1, Number(rawForm.get("count")) || 1),
        packs: packsSelected,
        flip, reverse, country, iphoneMeta,
      });

      // Client-side size guard — 5 GB max per file
      const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024;
      const oversized = uploadedFiles.filter(f => f.size > MAX_FILE_BYTES);
      if (oversized.length > 0) {
        const names = oversized.map(f => f.name).join(", ");
        const errMsg = `[CLT-006] ${t("vid.err.tooLarge", { names })}`;
        setErrorMsg(errMsg);
        setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: errMsg, status: "error", errorMsg: errMsg });
        setProcessing(false);
        return;
      }

      // AUCUNE vidéo réellement sélectionnée (page rechargée pendant un envoi,
      // fichier iPhone dont la copie temporaire a disparu…) : on s'arrête ICI.
      // Avant, le formulaire partait quand même avec une entrée vide, et le
      // serveur répondait « fichier corrompu / illisible » — un faux diagnostic
      // qui a fait chercher un problème de fichier là où il n'y en avait pas.
      if (!uploadedFiles.length || uploadedFiles.some((f) => f.size === 0)) {
        const e = new Error(t("vid.err.noFiles"));
        (e as Error & { validation?: boolean }).validation = true;
        throw e;
      }

      // All files go directly to Railway — reliable, no Supabase size limits
      let apiForm: FormData;
      if (uploadedFiles.length > 0 && uploadedFiles[0].size > 0) {
        setProgressMsg(t("vid.upload.start", { total: uploadedFiles.length }));
        setProgress(0);

        // PARALLEL uploads, bounded to 4 at a time. One-by-one before was safe
        // but slow — each file waited a full round-trip to the US-West server.
        // /api/upload-direct buffers each body in RAM, so we CAP concurrency:
        // 4 × file_size peak RAM is trivial on the 24 GB container, while
        // overlapping the latency gaps makes the upload phase far faster.
        setProgressMsg(t("dashboard.videosSimple.sendingVideos", { count: uploadedFiles.length }));
        // Adaptive: 4 in parallel normally (fast), but 2 when a file is large
        // (> 1 GB) — /api/upload-direct buffers each whole file in RAM, so this
        // caps peak upload memory regardless of file size.
        const UPLOAD_CONCURRENCY = uploadedFiles.some((f) => f.size > 1024 * 1024 * 1024) ? 2 : 4;
        const directUploadIds: string[] = new Array(uploadedFiles.length);
        const perFile: number[] = new Array(uploadedFiles.length).fill(0);
        let completedUploads = 0;
        let nextUploadIndex = 0;
        const uploadWorker = async () => {
          while (true) {
            const i = nextUploadIndex++;
            if (i >= uploadedFiles.length) return;
            const file = uploadedFiles[i];
            // Client-side duration check. We do NOT reject on probe.decodable=false:
            // iPhone HEVC can't decode in a <video> on Chrome/Firefox, but ffmpeg
            // handles it server-side (which has its own probe + 1-frame fallback).
            const probe = await probeVideoFile(file);
            if (probe.duration > 120) {
              const e = new Error(t("dashboard.videosCommon.durationExceeded", { name: file.name, max: 120, dur: Math.round(probe.duration) }));
              (e as Error & { validation?: boolean }).validation = true;
              throw e;
            }
            const uploadRes = await uploadWithProgress(
              `/api/upload-direct?fileName=${encodeURIComponent(file.name)}`,
              file,
              {
                signal: ctrl.signal,
                retries: 2,
                onProgress: (frac) => {
                  perFile[i] = frac;
                  const overall = perFile.reduce((a, b) => a + b, 0) / uploadedFiles.length;
                  setProgress(Math.round(overall * 30)); // upload phase = 0–30%
                },
              },
            ).catch((err: unknown) => {
              // Coupure réseau qui persiste après les nouvelles tentatives :
              // message ACTIONNABLE au lieu du générique « Une erreur est survenue ».
              if (err instanceof TypeError) {
                const e = new Error(t("vid.err.uploadCut", { name: file.name }));
                (e as Error & { validation?: boolean }).validation = true;
                throw e;
              }
              throw err;
            });
            if (!uploadRes.ok) {
              const j = await uploadRes.json().catch(() => ({}));
              throw new Error(j?.error || `[CLT-006] Erreur upload direct HTTP ${uploadRes.status}`);
            }
            const { uploadId } = await uploadRes.json();
            directUploadIds[i] = uploadId as string; // keep order aligned with fileNames
            perFile[i] = 1;
            completedUploads++;
            setProgressMsg(t("dashboard.videosSimple.uploadProgress", { done: completedUploads, total: uploadedFiles.length }));
            setProgress(Math.round((perFile.reduce((a, b) => a + b, 0) / uploadedFiles.length) * 30));
          }
        };
        await Promise.all(
          Array.from({ length: Math.min(UPLOAD_CONCURRENCY, uploadedFiles.length) }, uploadWorker)
        );

        setProgress(30);
        setProgressMsg(t("dashboard.videosSimple.sendingToServer"));

        apiForm = new FormData();
        for (const key of ["channel", "mode", "singles", "count", "packs", "country", "iphoneMeta", "simpleWatermark", "removeAiDetection", "textOverlay", "textOverlayPerFile"]) {
          const v = rawForm.get(key);
          if (v !== null) apiForm.append(key, v);
        }
        for (const id of directUploadIds) apiForm.append("directUploadIds", id);
        for (const f of uploadedFiles) apiForm.append("fileNames", f.name);
        apiForm.append("jobId", jobId);
      } else {
        // No files or empty — send as-is (fallback / local dev)
        apiForm = rawForm;
      }

      // Files are uploaded and the encode is about to start server-side — persist
      // the job so progress resumes if the user reloads or leaves the page.
      saveActiveJob(jobId, "simple");

      // ── SSE phase with automatic reconnection ────────────────────────────────
      // Files are already on Railway (directUploadIds) so re-POSTing is free —
      // no re-upload needed. On a transient network drop we retry up to 3 times.
      const MAX_SSE_RETRIES = 3;
      let sseAttempt = 0;
      // "Tu peux quitter la page" toast — pushed ONCE, the moment the server
      // actually starts ENCODING (synced with the visible "Encodage X/Y" so the
      // user sees it; not during upload, which can't survive a reload).
      let reassured = false;

      sseLoop: while (true) {
        if (sseAttempt > 0) {
          const delay = sseAttempt * 3000; // 3 s → 6 s → 9 s
          const reconnMsg = t("vid.sse.reconnecting", { attempt: sseAttempt, max: MAX_SSE_RETRIES });
          setProgressMsg(reconnMsg);
          setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: reconnMsg, status: "running" });
          await new Promise(r => setTimeout(r, delay));
          if (ctrl.signal.aborted) throw new DOMException("Aborted", "AbortError");
        }

        let sseError: unknown = null;

        try {
          const res = await fetch("/api/duplicate-video", {
            method: "POST",
            body: apiForm,
            signal: ctrl.signal,
          });

          if (!res.ok || !res.body) {
            const text = await res.text().catch(() => "");
            let code = res.status >= 500 ? "VID-002" : "VID-001";
            let parsed: any = null;
            try { parsed = JSON.parse(text); code = parsed?.code || code; } catch {}
            // Monthly limit reached → friendly upgrade modal (no badge / inline error).
            if (parsed?.limitReached) {
              removeJob(jobId);
              setLimitPlan(parsed.plan === "solo" ? "solo" : parsed.plan === "starter" ? "starter" : "free");
              setProcessing(false);
              return;
            }
            const errMsg = `[${code}] ${t("vid.err.generic")}`;
            setErrorMsg(errMsg);
            setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: errMsg, status: "error", errorMsg: errMsg });
            setProcessing(false);
            return;
          }

          // Read Server-Sent Events stream.
          // An inactivity watchdog aborts the fetch if no chunk arrives for 12 min.
          const INACTIVITY_MS = 12 * 60 * 1000;
          let inactivityTimer: ReturnType<typeof setTimeout> | null = null;
          const resetInactivity = () => {
            if (inactivityTimer) clearTimeout(inactivityTimer);
            inactivityTimer = setTimeout(() => ctrl.abort("timeout"), INACTIVITY_MS);
          };

          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buf = "";
          let receivedDone = false;

          resetInactivity();
          try {
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              resetInactivity();
              buf += decoder.decode(value, { stream: true });
              const lines = buf.split("\n");
              buf = lines.pop() ?? "";
              for (const line of lines) {
                if (!line.startsWith("data: ")) continue;
                try {
                  const evt = JSON.parse(line.slice(6));
                  // Encoding has visibly started → now tell the user they can leave.
                  if (!reassured && typeof evt.msg === "string" && evt.msg.includes("Encodage")) {
                    reassured = true;
                    pushNotification({
                      kind: "info",
                      title: t("dashboard.videosCommon.canLeaveTitle"),
                      body: t("dashboard.videosCommon.canLeaveBody"),
                      duration: 7000,
                    });
                  }
                  // Remap 0-100% from server to 30-100% in UI (0-30% was upload)
                  const pct = evt.percent !== undefined ? 30 + Math.round(evt.percent * 0.7) : undefined;
                  if (pct !== undefined) setProgress(pct);
                  if (evt.msg) setProgressMsg(evt.msg);
                  if (pct !== undefined || evt.msg) {
                    setJob({ id: jobId, type: "video", channel: "simple", progress: pct ?? 0, msg: evt.msg ?? "", status: "running" });
                  }
                  if (evt.fileReady) {
                    addCompletedFile(jobId, evt.fileReady);
                  }
                  if (evt.error) {
                    const code = evt.code || "VID-004";
                    const errMsg = `[${code}] ${evt.msg || t("vid.err.ffmpeg")}`;
                    setErrorMsg(errMsg);
                    setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: errMsg, status: "error", errorMsg: errMsg });
                    setProcessing(false);
                    return;
                  }
                  if (evt.done) {
                    receivedDone = true;
                    if (evt.usageWarning) setQuotaWarn(evt.usageWarning);
                    if (evt.warning) {
                      setErrorMsg(evt.warning);
                      setJob({ id: jobId, type: "video", channel: "simple", progress: 100, msg: evt.warning, status: "done" });
                    } else {
                      setJob({ id: jobId, type: "video", channel: "simple", progress: 100, msg: "Done", status: "done" });
                    }
                    setTimeout(() => removeJob(jobId), 6000);
                    router.refresh();
                    return;
                  }
                } catch {}
              }
            }
          } finally {
            if (inactivityTimer) clearTimeout(inactivityTimer);
          }

          if (receivedDone) break sseLoop;
          // Stream closed without done event — treat as recoverable network drop
          sseError = new Error("stream_closed_no_done");

        } catch (err: any) {
          if (err?.name === "AbortError") throw err; // stop/timeout/navigation — never retry
          sseError = err;
        }

        sseAttempt++;
        if (sseAttempt > MAX_SSE_RETRIES) {
          if ((sseError as Error)?.message === "stream_closed_no_done") {
            // Connection lost, but the encode keeps running server-side — don't
            // dead-end. Keep the resume marker and show the recovery panel.
            keepResume = true;
            setInterruptedJobId(jobId);
            setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: t("dashboard.videosCommon.interruptedTitle"), status: "interrupted" });
            router.refresh();
          } else {
            throw sseError; // exhausted retries → outer catch → CLT-005
          }
          break sseLoop;
        }
        // else: loop again after backoff delay
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        if (ctrl.signal.reason === "timeout") {
          const errMsg = `[CLT-003] ${t("vid.err.timeout")}`;
          setErrorMsg(errMsg);
          setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: errMsg, status: "error", errorMsg: errMsg });
        } else if (ctrl.signal.reason === "stopped") {
          // Stop button clicked — job is already marked stopped by stopJob(), keep it
        } else {
          // User navigated away or cancelled — remove from store silently
          removeJob(jobId);
        }
      } else {
        const rawMsg = (err as Error)?.message || "";
        console.error("[duplicate-video] client error:", rawMsg); // keep diagnostics for support
        const lower = rawMsg.toLowerCase();
        // Detect the client-side size guard by its error CODE (locale-independent —
        // the message itself is now translated) plus the Supabase storage phrase.
        const isStorageSize = rawMsg.includes("CLT-006") || lower.includes("maximum allowed size");
        // Client-side validation (duration > 120 s) carries a `validation` flag and an
        // already-localized, actionable message — show it as-is.
        const isValidation = (err as { validation?: boolean })?.validation === true;
        const errMsg = isStorageSize
          ? (rawMsg.includes("CLT-006") ? rawMsg : `[CLT-006] ${rawMsg}`)
          : isValidation
          ? rawMsg
          : t("dashboard.videosCommon.errorGeneric");
        setErrorMsg(errMsg);
        setJob({ id: jobId, type: "video", channel: "simple", progress: 0, msg: errMsg, status: "error", errorMsg: errMsg });
        if (!isStorageSize && !isValidation) router.refresh(); // surface partial successes in the file list
      }
    } finally {
      setProcessing(false);
      // Stop persisting the job UNLESS it was interrupted (recoverable): keep the
      // marker so "Reprendre"/reload re-attaches. (On a reload this finally never
      // runs anyway, so a normal in-flight job also survives for resume.)
      if (!keepResume) removeActiveJob(jobId);
    }
  }

  // Mirror a job that resumed in the global store (e.g. after a reload) so the
  // big inline bar comes back too — not just the floating badge bottom-right.
  const storeJobs = useSyncExternalStore(subscribe, snapshot, () => []);
  const resumedJob = storeJobs.find((j) => j.channel === "simple" && j.status === "running");
  const busy = processing || !!resumedJob;

  /* Compteur sur l'en-tête replié : sans lui, un réglage actif serait invisible
     et le user chercherait pourquoi ses copies ne ressemblent pas à l'original.
     Le pays ne compte pas — il est renseigné par défaut, pas « activé ». */
  const nbOptionsActives = [flip, reverse, shake, simpleWm, iphoneMeta, removeAi].filter(Boolean).length;

  /* Quelle intensité correspond à la sélection en cours ? On compare la liste
     des packs ET les intensités de mouvement : cocher un pack à la main doit
     éteindre la pastille, sinon elle mentirait sur ce qui va être appliqué. */
  const intensiteActive = INTENSITES.find((cle) => {
    const p = PRESETS[cle];
    if (p.packs.length !== packsSelected.length) return false;
    if (!p.packs.every((k) => packsSelected.includes(k))) return false;
    if (p.packs.includes("motion") && motionMode !== p.motion) return false;
    if (p.packs.includes("motion_dynamic") && motionDynamicMode !== p.motionDynamic) return false;
    if (simpleWm !== p.watermark) return false;
    return true;
  }) ?? null;

  const appliquerIntensite = (cle: Intensite) => {
    const p = PRESETS[cle];
    setSelected((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) next[k] = false;
      for (const k of p.packs) next[k] = true;
      return next;
    });
    setMotionMode(p.motion);
    setMotionDynamicMode(p.motionDynamic);
    setSimpleWm(p.watermark);
  };
  const shownProgress = processing ? progress : resumedJob ? resumedJob.progress : null;
  const shownMsg = processing ? progressMsg : resumedJob ? resumedJob.msg : "";

  // État d'ouverture du formulaire, gardé une fois : c'est ce que
  // « Reset » (bloc Templates) remet en place.
  const initialSettings = useRef<VideoSimpleSettings | null>(null);
  if (!initialSettings.current) initialSettings.current = snapshotVideoSimpleSettings();

  return (
    <>
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3">
        <h1 className="text-3xl font-extrabold tracking-tight">{t("dashboard.videosSimple.title")}</h1>
        <TrialCreditsPill />
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <TutorialVideoButton src="/tutorials/tuto-duplication-video-mode-simple-v2-fr.mp4" poster="/tutorials/tuto-duplication-video-mode-simple-v2-fr.jpg" srcEn="/tutorials/tuto-duplication-us.mp4" posterEn="/tutorials/tuto-duplication-us.jpg" title={t("dashboard.videosSimple.title")} />
        <ModuleHelp slug="duplication-video" />
      </div>
    </div>
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-6">
      {/* Réglages du créateur actif (workspaces Pro & Agence) */}
      <WorkspacePresetBar<VideoSimpleSettings> module="videoSimple" apply={applyVideoSimpleSettings} snapshot={snapshotVideoSimpleSettings} />
      <input type="hidden" name="textOverlay" value={textsActive ? JSON.stringify(texts) : ""} />
      {/* Aligné sur l'ordre des fichiers envoyés : réglages propres à chaque
          vidéo validée, null = réglages ci-dessus. */}
      <input type="hidden" name="textOverlayPerFile" value={canTexts && Object.keys(perVideo).length ? JSON.stringify(dzFiles.map((f) => perVideo[videoKey(f)] ?? null)) : ""} />
      <input type="hidden" name="channel" value="simple" />
      <input type="hidden" name="mode" value="simple" />
      <input type="hidden" name="singles" value={singlesJSON} />
      {country && <input type="hidden" name="country" value={country} />}
      {iphoneMeta && <input type="hidden" name="iphoneMeta" value="1" />}
      {/* ⚠️ Les champs cachés restent ICI, jamais dans « Options » : ce bloc se
          replie, et un réglage choisi puis replié doit quand même partir. */}
      <input type="hidden" name="simpleWatermark" value={simpleWm ? "1" : "0"} />
      <input type="hidden" name="removeAiDetection" value={removeAi ? "1" : "0"} />

      {/* Dropzone — seul élément avec bordure */}
      <div data-tour-id="video-dropzone" className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 space-y-3">
        <DriveImportButton accept="video" maxVideoSec={120} onFiles={(fs) => dzAddRef.current?.(fs)} />
        <Dropzone name="files" accept="video/*" multiple maxFiles={40} addFilesRef={dzAddRef} onFilesChange={setDzFiles} />
        <div data-tour-id="video-copies" className="max-w-xs">
          <label className="block text-sm font-medium text-[var(--app-text-muted)] mb-1.5">{t("dashboard.videosSimple.copiesLabel")}</label>
          <input type="number" name="count" min={1} defaultValue={1} className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-text)]" />
        </div>
      </div>

      <div className="h-px bg-[var(--app-border)]" />

      <input type="hidden" name="packs" value={packsSelected.join(",")} />

      {/* Intensité — l'entrée principale. Les packs restent accessibles juste
          en dessous pour qui veut composer sa propre recette. */}
      <div data-tour-id="video-presets">
        <h3 className="text-sm font-semibold text-[var(--app-text)]">{t("dashboard.videosSimple.presetsTitle")}</h3>
        <p className="mt-0.5 text-[12px] text-[var(--app-text-faint)]">{t("dashboard.videosSimple.presetsHint")}</p>

        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {INTENSITES.map((cle) => {
            const actif = intensiteActive === cle;
            const p = PRESETS[cle];
            return (
              // Un <div> et non un <button> : le « i » est lui-même une zone
              // réactive, et cliquer pour LIRE ne doit pas appliquer le mode.
              <div
                key={cle}
                className={[
                  "duup-glass relative rounded-xl px-4 py-3 transition",
                  actif ? "duup-choix--on" : "",
                ].join(" ")}
              >
                {/* Ce que ce mode coche, écrit depuis PRESETS : l'infobulle ne
                    peut pas se désynchroniser du réglage réellement appliqué. */}
                <span className="absolute right-2.5 top-2.5">
                  <InfoTooltip>
                    <span className="mb-1.5 block font-semibold text-[var(--app-text)]">
                      {t("dashboard.videosSimple.presetPacksTitle")}
                    </span>
                    <span className="block space-y-1">
                      {p.packs.map((k) => (
                        <span key={k} className="flex items-start gap-1.5">
                          <span className="text-indigo-400">·</span>
                          <span>
                            {t(`dashboard.videosSimple.packs.${k}.label`)}
                            {(k === "motion" || k === "motion_dynamic") && (
                              <span className="text-[var(--app-text-faint)]">
                                {" — "}
                                {t(`dashboard.videosSimple.packs.motion_dynamic.mode${(k === "motion" ? p.motion : p.motionDynamic) === "fort" ? "Fort" : "Doux"}`)}
                              </span>
                            )}
                          </span>
                        </span>
                      ))}
                    </span>
                    {p.watermark && (
                      <span className="mt-2 flex items-start gap-1.5 border-t border-[var(--app-border)] pt-2">
                        <span className="text-indigo-400">·</span>
                        <span>{t("vid.wm.title")}<span className="text-[var(--app-text-faint)]">{" — "}{t("dashboard.videosSimple.presetWatermarkNote")}</span></span>
                      </span>
                    )}
                    <span className="mt-2 block border-t border-[var(--app-border)] pt-2 text-[var(--app-text-faint)]">
                      {t("dashboard.videosSimple.presetOptionsNote")}
                    </span>
                  </InfoTooltip>
                </span>

                <button
                  type="button"
                  aria-pressed={actif}
                  onClick={() => appliquerIntensite(cle)}
                  className="block w-full pr-7 text-left"
                >
                <span className="flex items-center gap-2">
                  {/* Trois barres : le niveau se lit avant même le mot. */}
                  <span className="flex items-end gap-[3px]" aria-hidden>
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={[
                          "w-[3px] rounded-full transition",
                          i === 0 ? "h-2" : i === 1 ? "h-3" : "h-4",
                          i <= INTENSITES.indexOf(cle)
                            ? actif ? "bg-indigo-400" : "bg-[var(--app-text-muted)]"
                            : "bg-[var(--app-border-strong)]",
                        ].join(" ")}
                      />
                    ))}
                  </span>
                  <span className="text-[13.5px] font-semibold text-[var(--app-text)]">
                    {t(`dashboard.videosSimple.presets.${cle}.label`)}
                  </span>
                  {cle === "balanced" && (
                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-400">
                      {t("dashboard.videosSimple.presets.recommended")}
                    </span>
                  )}
                </span>
                <span className="mt-1.5 block text-[12px] leading-snug text-[var(--app-text-muted)]">
                  {t(`dashboard.videosSimple.presets.${cle}.desc`)}
                </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Packs */}
      <Section
        tourId="video-packs"
        title={t("dashboard.videosSimple.packsTitle")}
        hint={intensiteActive
          ? t("dashboard.videosSimple.packsFromPreset", { preset: t(`dashboard.videosSimple.presets.${intensiteActive}.label`) })
          : t("dashboard.videosSimple.packsHint")}
        count={packsSelected.length}
        open={packsOuverts}
        onToggle={() => setPacksOuverts((v) => !v)}
      >
        <p className="text-xs font-medium text-indigo-300/60 uppercase tracking-wide mb-2">{t("dashboard.videosSimple.noVisualChange")}</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 mb-4">
          {NO_VISUAL_PACKS.map((k) => (
            <PackCard
              key={k}
              name={k}
              label={t(`dashboard.videosSimple.packs.${k}.label`)}
              hint={t(`dashboard.videosSimple.packs.${k}.hint`)}
              help={t(`dashboard.videosSimple.packs.${k}.help`)}
              selected={selected[k]}
              onToggle={(n) => setSelected((s) => ({ ...s, [n]: !s[n] }))}
            />
          ))}
        </div>

        <p className="text-xs font-medium text-indigo-300/60 uppercase tracking-wide mb-2">{t("dashboard.videosSimple.withVisualChange")}</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {VISUAL_PACKS.map((k) => (
            <PackCard
              key={k}
              name={k}
              label={t(`dashboard.videosSimple.packs.${k}.label`)}
              hint={t(`dashboard.videosSimple.packs.${k}.hint`)}
              help={t(`dashboard.videosSimple.packs.${k}.help`)}
              selected={selected[k]}
              onToggle={(n) => setSelected((s) => ({ ...s, [n]: !s[n] }))}
              extra={
                k === "motion" || k === "motion_dynamic" ? (
                  <IntensitySwitch
                    value={k === "motion" ? motionMode : motionDynamicMode}
                    onChange={k === "motion" ? setMotionMode : setMotionDynamicMode}
                    labels={{
                      doux: t("dashboard.videosSimple.packs.motion_dynamic.modeDoux"),
                      fort: t("dashboard.videosSimple.packs.motion_dynamic.modeFort"),
                    }}
                  />
                ) : undefined
              }
            />
          ))}
        </div>
      </Section>

      {/* Options — repliées par défaut. Ce sont des réglages de finition : les
          laisser dépliées poussait le bouton « Dupliquer » hors de l'écran,
          alors que la plupart des duplications n'y touchent jamais. */}
      <Section
        tourId="video-options"
        title={t("dashboard.videosSimple.optionsTitle")}
        hint={t("dashboard.videosSimple.optionsHint")}
        count={nbOptionsActives}
        open={optionsOuvertes}
        onToggle={() => setOptionsOuvertes((v) => !v)}
      >
        <div>
          {/* Les interrupteurs d'abord, tous du même gabarit. */}
          {/* Marge négative : le padding qui donne sa zone de survol à chaque
              ligne ne doit pas décaler les interrupteurs par rapport au titre
              de la section et aux packs au-dessus. */}
          <div className="-mx-2.5 grid gap-x-6 sm:grid-cols-2 xl:grid-cols-3">
            <OptionLine checked={flip} onChange={setFlip} label={t("vid.opt.flip")} />
            <OptionLine checked={reverse} onChange={setReverse} label={t("vid.opt.reverse")} />
            <OptionLine checked={shake} onChange={setShake} label={t("vid.opt.shake")} />
            {/* Le watermark aléatoire est une option comme les autres : un
                interrupteur, et son explication sous le « i ». */}
            <OptionLine
              checked={simpleWm}
              onChange={setSimpleWm}
              label={t("vid.wm.title")}
              help={<>{t("vid.wm.sDesc1")} <b>{t("vid.wm.sDescBold")}</b> {t("vid.wm.sDesc2")}</>}
            />
            <OptionLine
              checked={iphoneMeta}
              onChange={setIphoneMeta}
              label={`⚡ ${t("dashboard.videosSimple.iphoneMetaLabel")}`}
              help={t("dashboard.videosSimple.iphoneMetaHint")}
            />
            <OptionLine
              checked={removeAi}
              onChange={setRemoveAi}
              label={`🛡️ ${t("vid.opt.removeAi")}`}
              help={t("vid.opt.removeAiHint")}
            />
          </div>

          {/* Le pays n'est pas un interrupteur : il a sa ligne, sous un trait,
              plutôt que d'être coincé entre deux bascules. */}
          <div className="mt-3 border-t border-[var(--app-border)] pt-4">
            <label className="mb-1.5 block text-sm font-medium text-[var(--app-text-muted)]">{t("dashboard.videosSimple.countryLabel")}</label>
            <CountrySelect
              name="country_select"
              value={country}
              onChange={setCountry}
              className="w-full max-w-xs rounded-lg border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-sm text-[var(--app-text)]"
            />
          </div>
        </div>
      </Section>

      {/* Captions et Sous-titres (BETA) — deux blocs, chacun ses réglages et
          son « Varier sur chaque copie », un aperçu commun. Repliés par défaut. */}
      <Section
        title={t("textOverlay.captionsTitle")}
        hint={t("textOverlay.captionsHint")}
        count={canTexts && texts.caption.enabled && texts.caption.text.trim() ? 1 : 0}
        open={captionsOuvertes}
        onToggle={() => setCaptionsOuvertes((v) => !v)}
        tourId="simple-captions"
        badge={<span className="inline-flex gap-1.5">{!canTexts && <ProBadge label={t("textOverlay.proBadge")} />}<BetaBadge label={t("textOverlay.beta")} /></span>}
      >
        {canTexts
          ? <CaptionsPanel value={texts} onChange={setTexts} files={dzFiles} copy={previewCopy} onCopy={setPreviewCopy} pv={pv} />
          : <TextsProLock onPlans={openPlans} />}
      </Section>
      <Section
        title={t("textOverlay.subtitlesTitle")}
        hint={t("textOverlay.subtitlesHint")}
        count={canTexts && texts.subtitles.enabled ? 1 : 0}
        open={sousTitresOuverts}
        onToggle={() => setSousTitresOuverts((v) => !v)}
        tourId="simple-subtitles"
        badge={<span className="inline-flex gap-1.5">{!canTexts && <ProBadge label={t("textOverlay.proBadge")} />}<BetaBadge label={t("textOverlay.beta")} /></span>}
      >
        {canTexts
          ? <SubtitlesPanel value={texts} onChange={setTexts} files={dzFiles} copy={previewCopy} onCopy={setPreviewCopy} pv={pv} />
          : <TextsProLock onPlans={openPlans} />}
      </Section>

      {/* Templates — même design et même logique que le duplicateur Avancé :
          le formulaire complet (packs, intensités, options, captions,
          sous-titres) enregistré dans le compte, rechargé en un clic. */}
      <SimpleTemplates<VideoSimpleSettings>
        apply={applyVideoSimpleSettings}
        snapshot={snapshotVideoSimpleSettings}
        onReset={() => { if (initialSettings.current) applyVideoSimpleSettings(initialSettings.current); setCaptionsOuvertes(false); setSousTitresOuverts(false); }}
      />

      {/* Barre d'action COLLANTE. Le formulaire fait deux à trois écrans une
          fois les packs dépliés : le bouton restait en bas, hors de vue, et il
          fallait remonter/redescendre entre le choix de l'intensité et le
          lancement. Elle reste au bas de la fenêtre, quoi qu'on fasse. */}
      <div
        className="sticky bottom-0 z-30 -mx-6 border-t border-[var(--app-border)] px-6 py-3.5"
        style={{ background: "color-mix(in srgb, var(--app-bg) 82%, transparent)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)" }}
      >
        <SubmitWithProgress pending={busy} />

      {busy && shownProgress !== null && (
        <div className="mt-2">
          <div className="h-1.5 w-full rounded-full bg-[var(--app-surface-2)] overflow-hidden">
            <div
              className="h-1.5 rounded-full bg-gradient-to-r from-indigo-500 to-sky-500 transition-[width] duration-200"
              style={{ width: `${Math.max(0, Math.min(100, shownProgress))}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-[var(--app-text-muted)]">{shownMsg || t("vid.progress.percent", { percent: shownProgress })}</p>
        </div>
      )}

      {interruptedJobId ? (
        <InterruptedRecovery jobId={interruptedJobId} onDismiss={() => setInterruptedJobId(null)} />
      ) : errorMsg ? (
        <p className="mt-3 rounded-lg border border-red-500/20 bg-red-500/[0.06] px-4 py-2 text-sm text-red-400">
          {errorMsg}
        </p>
      ) : null}
      </div>
    </form>

      {/* Monthly video limit reached → friendly upgrade modal, then the usual
          plan picker (UpgradePlanModal). */}
      <LimitReachedModal
        open={limitPlan !== null && !showUpgrade}
        plan={limitPlan ?? "free"}
        resource="videos"
        onClose={() => setLimitPlan(null)}
        onUpgrade={() => setShowUpgrade(true)}
      />
      <UpgradePlanModal
        open={showUpgrade}
        currentPlan={limitPlan ?? "free"}
        onClose={() => { setShowUpgrade(false); setLimitPlan(null); }}
      />
      {/* Gentle 80% heads-up (free/solo) — same design, non-blocking. */}
      <QuotaWarningModal
        open={quotaWarn !== null && limitPlan === null && !showUpgrade}
        plan={quotaWarn?.plan ?? "free"}
        resource="videos"
        current={quotaWarn?.current ?? 0}
        limit={quotaWarn?.limit ?? 0}
        onClose={() => setQuotaWarn(null)}
        onUpgrade={() => { setLimitPlan(quotaWarn?.plan ?? "free"); setShowUpgrade(true); setQuotaWarn(null); }}
      />
    </>
  );
}