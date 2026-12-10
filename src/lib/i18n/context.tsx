"use client";

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import en from "./en.json";
import fr from "./fr.json";

export type Locale = "en" | "fr";

const translations: Record<Locale, Record<string, unknown>> = { en, fr };

interface I18nContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextType | null>(null);

function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const keys = path.split(".");
  let current: unknown = obj;
  for (const key of keys) {
    if (current == null || typeof current !== "object") return path;
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === "string" ? current : path;
}

// Cookie used by the middleware to remember the user's manual override of
// the geo-detected locale. Set when setLocale() is called.
const LANG_COOKIE = "duupflow_lang";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

function writeLangCookie(locale: Locale) {
  if (typeof document === "undefined") return;
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${LANG_COOKIE}=${locale}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
}

interface LanguageProviderProps {
  children: ReactNode;
  /**
   * When provided, the provider is in **URL-driven mode**: the locale is
   * locked to this value (typically passed from a [locale] route segment
   * server layout). Used on the landing + auth pages where the URL is the
   * source of truth.
   *
   * When omitted, the provider is in **storage-driven mode**: the locale
   * is read from localStorage and a toggle (LanguageSwitch) can change it.
   * Used inside /dashboard/* where the user picks the language manually.
   */
  initialLocale?: Locale;
  /**
   * Storage-driven mode only: the language the server read from the
   * `duupflow_ui_lang` cookie (mirror of localStorage). Used for the first
   * render so the dashboard no longer flashes in English before mount.
   */
  storageHint?: Locale;
}

/* Miroir de localStorage("duupflow_ui_lang") lisible par le serveur. Distinct de
   duupflow_lang (réservé au choix EXPLICITE, lu par la redirection géo). */
const UI_LANG_COOKIE = "duupflow_ui_lang";
function writeUiLangCookie(locale: Locale) {
  try {
    document.cookie = `${UI_LANG_COOKIE}=${locale}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax`;
  } catch {}
}

/** Remplace les {variables} d'un texte traduit. */
function interpolate(value: string, vars?: Record<string, string | number>): string {
  if (!vars) return value;
  let out = value;
  Object.entries(vars).forEach(([k, v]) => { out = out.replace(`{${k}}`, String(v)); });
  return out;
}

export function LanguageProvider({ children, initialLocale, storageHint }: LanguageProviderProps) {
  const urlDriven = initialLocale !== undefined;
  const [locale, setLocaleState] = useState<Locale>(initialLocale ?? storageHint ?? "en");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (urlDriven) {
      // URL is the source of truth — keep state in sync when the URL locale
      // changes via client-side navigation (e.g. /fr → /en) so consumers
      // mounted above the [locale] segment (the marketing Header) update too.
      setLocaleState(initialLocale!);
      // Mirror to localStorage so the dashboard (storage-driven) shows the
      // same language after sign-in.
      //
      // IMPORTANT: we do NOT write the cookie here. The cookie is reserved
      // for an *explicit* user choice (LanguageSwitch toggle). If we wrote
      // it on every URL visit, a French visitor accidentally landing on /en
      // would get locked there forever — even if our geo-detect later starts
      // resolving to FR correctly.
      try {
        localStorage.setItem("duupflow_lang", initialLocale!);
      } catch {}
      writeUiLangCookie(initialLocale!);
      document.documentElement.lang = initialLocale!;
      setMounted(true);
      return;
    }
    // Storage-driven mode (dashboard)
    const saved = localStorage.getItem("duupflow_lang") as Locale | null;
    if (saved === "fr" || saved === "en") {
      setLocaleState(saved);
      writeUiLangCookie(saved);
      document.documentElement.lang = saved;
    }
    setMounted(true);
  }, [urlDriven, initialLocale]);

  const setLocale = useCallback(
    (newLocale: Locale) => {
      setLocaleState(newLocale);
      try {
        localStorage.setItem("duupflow_lang", newLocale);
      } catch {}
      writeLangCookie(newLocale);
      writeUiLangCookie(newLocale);
      if (typeof document !== "undefined") document.documentElement.lang = newLocale;
    },
    []
  );

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>): string => {
      let value = getNestedValue(translations[locale] as Record<string, unknown>, key);
      if (value === key) {
        // Fallback to English
        value = getNestedValue(translations.en as Record<string, unknown>, key);
      }
      return interpolate(value, vars);
    },
    [locale]
  );

  // In URL-driven mode the SSR/initial render is already correct → no flash.
  // In storage-driven mode we render with EN until mount to avoid hydration mismatch.
  // Avant le montage : la langue lue côté serveur (cookie miroir) si on l'a,
  // sinon EN. Les {variables} sont toujours remplacées (bug « (max {max}) »).
  const preMount: Locale = storageHint ?? "en";
  const effectiveLocale: Locale = urlDriven ? locale : (mounted ? locale : preMount);
  const effectiveT = (urlDriven || mounted)
    ? t
    : (key: string, vars?: Record<string, string | number>) => {
        let value = getNestedValue(translations[preMount] as Record<string, unknown>, key);
        if (value === key) value = getNestedValue(translations.en as Record<string, unknown>, key);
        return interpolate(value, vars);
      };

  const contextValue: I18nContextType = {
    locale: effectiveLocale,
    setLocale,
    t: effectiveT,
  };

  return <I18nContext.Provider value={contextValue}>{children}</I18nContext.Provider>;
}

export function useTranslation() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error("useTranslation must be used within LanguageProvider");
  }
  return context;
}

export function useLocale(): Locale {
  const { locale } = useTranslation();
  return locale;
}
