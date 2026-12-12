"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { useTranslation } from "@/lib/i18n/context";
import { publicPath } from "@/lib/i18n/routes";
import { bindNotificationsUser } from "./components/notificationStore";
import ThemeToggle from "./components/ThemeToggle";
import WorkspaceSwitcher from "./components/WorkspaceSwitcher";
import FeatureRequestModal, { OPEN_IDEA_EVENT } from "./components/FeatureRequestModal";
import FastEditSoonModal, { OPEN_FAST_EDIT_SOON } from "./components/FastEditSoonModal";
import { Badge, Button } from "@/components/ui";

const COLLAPSE_KEY = "duupflow_sidebar_collapsed";

function NavItem({
  href, label, icon, badge, tourId, collapsed, soon,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: string;
  tourId?: string;
  collapsed: boolean;
  /** Module en construction : ouvre la fenêtre « en construction » au lieu de la page. */
  soon?: boolean;
}) {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));

  // En local (next dev), on va droit à la page pour pouvoir la tester ;
  // en ligne, la fenêtre « en construction ».
  if (soon && process.env.NODE_ENV !== "development") {
    return (
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_FAST_EDIT_SOON))}
        data-tour-id={tourId}
        title={collapsed ? label : undefined}
        className={[
          "flex w-full items-center rounded-control text-left text-sm font-medium transition-all",
          collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5",
          active ? "bg-primary/10 text-primary" : "text-ink-muted hover:text-ink hover:bg-subtle",
        ].join(" ")}
      >
        <span className={active ? "text-primary" : "text-ink-muted"}>{icon}</span>
        {!collapsed && <span className="min-w-0 flex-1 whitespace-nowrap leading-tight">{label}</span>}
        {!collapsed && badge && <Badge variant="accent" className="h-5 gap-1 px-1.5 text-xs">{badge}</Badge>}
      </button>
    );
  }

  return (
    <Link
      href={href}
      data-tour-id={tourId}
      title={collapsed ? label : undefined}
      className={[
        "flex items-center rounded-control text-sm font-medium transition-all",
        collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5",
        active ? "bg-primary/10 text-primary" : "text-ink-muted hover:text-ink hover:bg-subtle",
      ].join(" ")}
    >
      <span className={active ? "text-primary" : "text-ink-muted"}>
        {icon}
      </span>
      {!collapsed && <span className="min-w-0 flex-1 whitespace-nowrap leading-tight">{label}</span>}
      {!collapsed && badge && (
        <Badge variant="accent" className="h-5 gap-1 px-1.5 text-xs">{badge}</Badge>
      )}
      {!collapsed && active && (
        <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-primary" />
      )}
    </Link>
  );
}

type SubLink = { href: string; label: string; icon: React.ReactNode };

// Module « Duplication » fusionné : au survol, un flyout raccroché au module
// propose de choisir Images ou Vidéos (chacun redirige vers son module). Le
// flyout est un descendant DOM du conteneur → le :hover CSS le garde ouvert même
// s'il déborde visuellement à droite (pas de zone morte). Sur mobile, le drawer
// affiche les deux liens séparément (cf. rendu mobile).
function DuplicationNavItem({ collapsed, subitems }: { collapsed: boolean; subitems: SubLink[] }) {
  const pathname = usePathname();
  const { t } = useTranslation();
  const active = subitems.some((s) => pathname === s.href || pathname.startsWith(s.href));
  const triggerRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  // Le flyout est en position: FIXED (calculée depuis le module) pour ÉCHAPPER au
  // clipping de la sidebar (overflow-y-auto clippe aussi l'horizontal) — sinon le
  // popup qui déborde à droite est coupé. Un petit délai à la fermeture ponte le gap
  // trigger→flyout.
  const show = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    const r = triggerRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.top, left: r.right + 8 });
    setOpen(true);
  };
  const hide = () => { closeTimer.current = setTimeout(() => setOpen(false), 130); };

  return (
    <div ref={triggerRef} className="relative" onMouseEnter={show} onMouseLeave={hide}>
      <div
        tabIndex={0}
        data-tour-id="nav-duplication"
        title={collapsed ? t("dashboard.sidebar.duplication") : undefined}
        onClick={() => (open ? hide() : show())}
        className={[
          "flex cursor-pointer items-center rounded-control text-sm font-medium transition-all outline-none",
          collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5",
          "focus-visible:ring-4 focus-visible:ring-primary/25",
          active ? "bg-primary/10 text-primary" : "text-ink-muted hover:text-ink hover:bg-subtle",
        ].join(" ")}
      >
        <span className={active ? "text-primary" : "text-ink-muted"}>
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
        </span>
        {!collapsed && <span className="flex-1 leading-tight">{t("dashboard.sidebar.duplication")}</span>}
        {!collapsed && (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
        )}
      </div>

      {/* PORTAIL vers <body> : la sidebar a un backdrop-filter, qui fait qu'un enfant
          position:fixed se cale sur la sidebar (et reste clippé par son overflow). Le
          portail sort le flyout de la sidebar → plus de clipping. */}
      {open && typeof document !== "undefined" && createPortal(
        <div
          style={{ position: "fixed", top: pos.top, left: pos.left, zIndex: 200 }}
          onMouseEnter={show}
          onMouseLeave={hide}
        >
          <div className="min-w-[200px] rounded-card border border-line bg-surface p-2 shadow-2">
            <div className="px-2.5 pb-1.5 pt-0.5 text-xs font-bold uppercase tracking-wider text-ink-muted">
              {t("dashboard.sidebar.duplicationChoose")}
            </div>
            {subitems.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-control px-3 py-2.5 text-sm font-semibold text-ink-muted transition hover:bg-primary/10 hover:text-ink"
              >
                <span className="text-primary">{s.icon}</span>
                <span>{s.label}</span>
              </Link>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

function BottomLink({
  href, label, icon, tourId, collapsed, badge,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  tourId?: string;
  collapsed: boolean;
  badge?: string;
}) {
  return (
    <Link
      href={href}
      data-tour-id={tourId}
      title={collapsed ? label : undefined}
      className={[
        "flex items-center rounded-control text-sm text-ink-muted hover:text-ink hover:bg-subtle transition-all w-full mb-1",
        collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2",
      ].join(" ")}
    >
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="flex-1">{label}</span>}
      {!collapsed && badge && (
        <Badge variant="accent" className="h-5 gap-1 px-1.5 text-xs">{badge}</Badge>
      )}
    </Link>
  );
}

// Variante bouton de BottomLink : ouvre une fenêtre au lieu d'une page.
function BottomButton({
  label, icon, collapsed, onClick, tourId,
}: {
  label: string;
  tourId?: string;
  icon: React.ReactNode;
  collapsed: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-tour-id={tourId}
      title={collapsed ? label : undefined}
      className={[
        "flex items-center rounded-control text-sm text-ink-muted hover:text-ink hover:bg-subtle transition-all w-full mb-1",
        collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2",
      ].join(" ")}
    >
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="flex-1 text-left">{label}</span>}
    </button>
  );
}

const IdeaIcon = (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18h6" /><path d="M10 22h4" />
    <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
  </svg>
);

// Variante externe de BottomLink : ouvre une URL http(s) dans un nouvel onglet
// (ex. portail affilié FirstPromoter, hébergé hors de l'app).
function ExternalBottomLink({
  href, label, icon, collapsed, badge,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  collapsed: boolean;
  badge?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={collapsed ? label : undefined}
      className={[
        "flex items-center rounded-control text-sm text-ink-muted hover:text-ink hover:bg-subtle transition-all w-full mb-1",
        collapsed ? "justify-center px-0 py-2" : "gap-3 px-3 py-2",
      ].join(" ")}
    >
      <span className="shrink-0">{icon}</span>
      {!collapsed && <span className="flex-1">{label}</span>}
      {!collapsed && badge && (
        <Badge variant="accent" className="h-5 gap-1 px-1.5 text-xs">{badge}</Badge>
      )}
      {!collapsed && (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
      )}
    </a>
  );
}

/**
 * Carte du compte (bas de la sidebar) → petit menu : Paramètres, Plan & token,
 * Affiliation, Déconnexion. Rendu en portail : la sidebar (overflow +
 * backdrop-filter) couperait le menu.
 */
function UserMenu({
  collapsed, name, sub, email, onLogout,
}: { collapsed: boolean; name: string; sub?: string | null; email: string | null; onLogout: () => void }) {
  const { t } = useTranslation();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ bottom: 0, left: 0, width: 240 });
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function toggle() {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ bottom: window.innerHeight - r.top + 8, left: r.left, width: Math.max(r.width, 248) });
    setOpen((o) => !o);
  }

  const avatar = (size: string) => (
    <div className={`${size} rounded-control shrink-0 flex items-center justify-center bg-primary text-white`}>
      <UserIcon />
    </div>
  );
  const item = "flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-sm font-medium text-ink-muted transition hover:bg-subtle hover:text-ink";
  const ico = "h-4 w-4 shrink-0 text-ink-muted";

  return (
    <>
      <button
        ref={ref}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        // Cible de l'étape « Active ton plan » du parcours guidé : Plan & token
        // est dans ce menu (le clic sur l'entrée change de page → étape suivante).
        data-tour-id="nav-abonnement"
        title={collapsed ? name : undefined}
        className={collapsed
          ? "mt-1 flex w-full justify-center"
          : `mt-1 flex w-full items-center gap-3 rounded-control border bg-surface px-3 py-2.5 text-left shadow-1 transition-colors hover:bg-subtle ${open ? "border-primary" : "border-line hover:border-line-strong"}`}
      >
        {avatar(collapsed ? "h-8 w-8" : "h-7 w-7")}
        {!collapsed && (
          <>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-ink-muted truncate leading-none mb-0.5">{name}</p>
              {sub && <p className="text-xs text-ink-muted truncate leading-none">{sub}</p>}
            </div>
            <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-ink-muted transition-transform ${open ? "-rotate-90" : ""}`} fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </>
        )}
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <>
          <div className="fixed inset-0 z-[190]" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="fixed z-[200] rounded-card border border-line bg-surface p-2 shadow-2"
            style={{ bottom: pos.bottom, left: pos.left, width: pos.width }}
          >
            <div className="flex items-center gap-3 px-3 pb-3 pt-2">
              {avatar("h-9 w-9")}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink">{name}</p>
                {email && <p className="truncate text-xs text-ink-muted">{email}</p>}
              </div>
            </div>
            <div className="my-1 h-px bg-line" />
            <Link href="/dashboard/settings" role="menuitem" className={item}>
              <svg viewBox="0 0 24 24" className={ico} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>
              {t("dashboard.sidebar.parametres")}
            </Link>
            <Link href="/dashboard/abonnement" role="menuitem" className={item}>
              <svg viewBox="0 0 24 24" className={ico} fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2" /><path d="M1 10h22" /></svg>
              {t("dashboard.sidebar.abonnement")}
            </Link>
            <a href="https://duupflow.firstpromoter.com/signup" target="_blank" rel="noopener noreferrer" role="menuitem" className={item}>
              <svg viewBox="0 0 24 24" className={ico} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>
              <span className="flex-1">{t("dashboard.sidebar.affiliation")}</span>
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
            </a>
            <div className="my-1 h-px bg-line" />
            <button type="button" role="menuitem" onClick={() => { setOpen(false); onLogout(); }} className={`${item} !text-danger hover:!bg-danger/5`}>
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
              {t("dashboard.sidebar.deconnexion")}
            </button>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}

function UserIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

type Profile = { first_name: string; agency_name: string; is_guest: boolean; host_user_id: string | null };

export default function Sidebar({ fastEditOpen = false }: { fastEditOpen?: boolean }) {
  const router = useRouter();
  const supabase = createClient();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [hostAgency, setHostAgency] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ideaOpen, setIdeaOpen] = useState(false);
  const closeIdea = useCallback(() => setIdeaOpen(false), []);
  // L'annonce (FeatureRequestAnnounce) peut ouvrir la fenêtre d'idées.
  useEffect(() => {
    const open = () => setIdeaOpen(true);
    window.addEventListener(OPEN_IDEA_EVENT, open);
    return () => window.removeEventListener(OPEN_IDEA_EVENT, open);
  }, []);
  const pathname = usePathname();
  const { t, locale } = useTranslation();

  // Close the mobile drawer whenever the route changes (a nav link was tapped).
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Lock body scroll while the mobile drawer is open.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [mobileOpen]);

  // Skip the persist write on the very first effect pass (before we've read
  // the stored value).
  const skipPersist = useRef(true);

  // Nav grouped per spec — a separator is drawn between each group:
  //   Accueil · [Images, Vidéos] · [Compresseur, Comparateur] · [Variation IA, Détection IA]
  const NAV_GROUPS: Array<
    Array<{ href: string; label: string; icon: React.ReactNode; badge?: string; tourId?: string; soon?: boolean; duplication?: SubLink[] }>
  > = [
    [
      {
        href: "/dashboard",
        label: t("dashboard.sidebar.accueil"),
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        ),
      },
    ],
    [
      // Module DUPLICATION fusionné (Images + Vidéos) → flyout de choix au survol.
      {
        href: "/dashboard/videos", // repli (le rendu spécial gère la navigation)
        label: t("dashboard.sidebar.duplication"),
        icon: null,
        duplication: [
          {
            href: "/dashboard/images",
            label: t("dashboard.sidebar.images"),
            icon: (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            ),
          },
          {
            href: "/dashboard/videos",
            label: t("dashboard.sidebar.videos"),
            icon: (
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="5" width="14" height="14" rx="2" />
                <path d="M16 9l5-3v12l-5-3V9z" />
              </svg>
            ),
          },
        ],
      },
      // Éditeur IA — l'accès est réservé au plan Pro (gate serveur sur la page,
      // comme l'API). Les non-Pro voient l'écran d'upgrade.
      {
        href: "/dashboard/ai-editor",
        label: t("dashboard.sidebar.aiEditor"),
        tourId: "nav-ai-editor",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 4V2" /><path d="M15 16v-2" /><path d="M8 9h2" /><path d="M20 9h2" /><path d="M17.8 11.8 19 13" /><path d="M15 9h0" /><path d="M17.8 6.2 19 5" /><path d="m3 21 9-9" /><path d="M12.2 6.2 11 5" />
          </svg>
        ),
      },
      // Fast Edit — en construction (badge « Nouveau ») : la sidebar ouvre une fenêtre
      // « en cours de construction », sauf pour les comptes autorisés
      // (lib/fast-edit/access : admins, FAST_EDIT_OWNERS et leurs invités).
      {
        href: "/dashboard/fast-edit",
        label: "Fast Edit",
        badge: t("fastEdit.newBadge"),
        soon: !fastEditOpen,
        tourId: "nav-fast-edit",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
          </svg>
        ),
      },
      {
        href: "/dashboard/import",
        label: "Scraper",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
        ),
      },
    ],
    [
      {
        href: "/dashboard/compress",
        label: t("dashboard.sidebar.compresseur"),
        tourId: "nav-compress",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="4 14 10 14 10 20" />
            <polyline points="20 10 14 10 14 4" />
            <line x1="14" y1="10" x2="21" y2="3" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
        ),
      },
      {
        href: "/dashboard/similarity",
        label: t("dashboard.sidebar.comparateur"),
        tourId: "nav-similarity",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.35-4.35" />
          </svg>
        ),
      },
    ],
    [
      {
        href: "/dashboard/generate",
        label: t("dashboard.sidebar.variationIA"),
        tourId: "nav-variation",
        icon: (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6L12 2z" />
          </svg>
        ),
      },
      // « Détection IA » n'est plus un module : c'est devenu l'option « Retirer
      // la détection IA » de la duplication (vidéo simple/avancé + images). Le
      // code du module reste en place (/dashboard/ai-detection redirige).
    ],
  ];

  // Restore persisted collapse state on mount. With no saved preference yet,
  // start collapsed on mobile only (≤767px, below Tailwind's md breakpoint);
  // desktop/tablet keep the expanded default.
  useEffect(() => {
    try {
      const stored = localStorage.getItem(COLLAPSE_KEY);
      if (stored === "1") {
        setCollapsed(true);
      } else if (stored === null && window.matchMedia("(max-width: 767px)").matches) {
        setCollapsed(true);
      }
    } catch {}
  }, []);

  // Persist whenever the user toggles (skip the initial pass).
  useEffect(() => {
    if (skipPersist.current) {
      skipPersist.current = false;
      return;
    }
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {}
  }, [collapsed]);

  useEffect(() => {
    async function loadProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setEmail(user.email ?? null);

      const { data } = await supabase
        .from("profiles")
        .select("first_name, agency_name, is_guest, host_user_id")
        .eq("id", user.id)
        .single();

      if (data) {
        setProfile(data);
        if (data.is_guest && data.host_user_id) {
          const { data: hostProfile } = await supabase
            .from("profiles")
            .select("agency_name")
            .eq("id", data.host_user_id)
            .single();
          if (hostProfile) setHostAgency(hostProfile.agency_name);
        }
      }
    }
    loadProfile();
  }, []);

  async function handleLogout() {
    // Empty the (per-user) notification panel immediately so it can't flash to
    // the next account that signs in on this browser.
    bindNotificationsUser(null);
    await supabase.auth.signOut();
    router.push(publicPath(locale, "/login"));
    router.refresh();
  }

  const displayName = profile?.first_name ?? "—";
  const displayAgency = profile?.is_guest ? hostAgency : profile?.agency_name;

  return (
    <>
    {/* ===== Desktop sidebar (hidden on mobile — replaced by the hamburger) ===== */}
    <aside
      className={[
        // Barre « flottante » : décollée des bords, coins arrondis.
        "hidden md:flex shrink-0 flex-col overflow-y-auto relative z-10 transition-[width] duration-300 ease-out",
        "md:my-3 md:ml-3 rounded-card border border-line bg-surface shadow-1 backdrop-blur-xl",
        collapsed ? "w-16" : "w-56",
      ].join(" ")}
    >
      {/* Brand — logo doubles as the "expand" trigger when collapsed; the
          chevron button (expanded only) collapses it. */}
      <div className={["shrink-0 flex items-center pt-6 pb-5", collapsed ? "justify-center px-2" : "gap-2.5 px-5"].join(" ")}>
        <button
          type="button"
          onClick={() => { if (collapsed) setCollapsed(false); }}
          title={collapsed ? t("dashboard.sidebar.expandMenu") : undefined}
          aria-label={collapsed ? t("dashboard.sidebar.expandMenu") : "DuupFlow"}
          className={collapsed ? "cursor-pointer transition-transform hover:scale-105" : "cursor-default shrink-0"}
        >
          <Image
            src="/logo-mark.png"
            alt="DuupFlow"
            width={200}
            height={200}
            className={collapsed ? "h-8 w-8 object-contain" : "h-9 w-auto object-contain"}
            priority
          />
        </button>
        {!collapsed && (
          <span className="text-2xl font-bold tracking-tight leading-none whitespace-nowrap">
            <span className="text-ink">Duup</span>
            <span className="dash-flow">Flow</span>
          </span>
        )}
      </div>

      <div className={[collapsed ? "mx-2" : "mx-4", "mb-3 h-px shrink-0 bg-line"].join(" ")} />

      {/* Créateur actif (workspaces, Pro & Agence) — rien pour les autres plans. */}
      <WorkspaceSwitcher collapsed={collapsed} />

      <div className="flex flex-col flex-1 min-h-0">
        <nav className="flex-1 px-3 pb-4 space-y-0.5 overflow-y-auto pt-1">
          {NAV_GROUPS.map((group, gi) => (
            <div key={gi} className="space-y-0.5">
              {gi > 0 && (
                <div className={[collapsed ? "mx-2" : "mx-3", "my-2 h-px bg-line"].join(" ")} />
              )}
              {group.map((item) => item.duplication
                ? <DuplicationNavItem key="duplication" collapsed={collapsed} subitems={item.duplication} />
                : <NavItem key={item.href} {...item} collapsed={collapsed} />
              )}
            </div>
          ))}
        </nav>

        {/* Bottom section */}
        <div className="px-3 pb-5 shrink-0">
          <div className={[collapsed ? "mx-1" : "mx-2", "mb-3 h-px bg-line"].join(" ")} />

          <BottomLink
            href="/dashboard/developers"
            label="API"
            collapsed={collapsed}
            icon={
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 18 22 12 16 6" />
                <polyline points="8 6 2 12 8 18" />
              </svg>
            }
          />

          <BottomButton tourId="sidebar-amelioration" label={t("dashboard.sidebar.amelioration")} collapsed={collapsed} icon={IdeaIcon} onClick={() => setIdeaOpen(true)} />

          <BottomLink
            href="/dashboard/support"
            label={t("dashboard.sidebar.support")}
            collapsed={collapsed}
            icon={
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            }
          />

          {/* Carte du compte → menu (Paramètres, Plan & token, Affiliation, Déconnexion). */}
          <UserMenu collapsed={collapsed} name={displayName} sub={displayAgency} email={email} onLogout={handleLogout} />

          <div className={["mt-1 flex gap-2", collapsed ? "flex-col items-center" : "items-center"].join(" ")}>
            <button
              onClick={handleLogout}
              title={collapsed ? t("dashboard.sidebar.deconnexion") : undefined}
              className={[
                "flex items-center rounded-control text-sm text-ink-muted hover:text-danger hover:bg-danger/5 transition-all",
                collapsed ? "justify-center px-0 py-2" : "flex-1 gap-2.5 px-3 py-1.5",
              ].join(" ")}
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              {!collapsed && <span>{t("dashboard.sidebar.deconnexion")}</span>}
            </button>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </aside>

    {/* ===== Mobile top bar (hamburger) — visible below md ===== */}
    <div
      className="md:hidden fixed top-0 inset-x-0 z-[90] h-14 flex items-center gap-3 px-4 border-b border-line bg-surface backdrop-blur-xl"
    >
      <Button variant="secondary" iconOnly onClick={() => setMobileOpen(true)} aria-label={t("nav.menuLabel")}>
        <span className="flex flex-col items-center gap-[5px]">
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
        </span>
      </Button>
      <Link href="/dashboard" className="flex items-center gap-2">
        <Image src="/logo-mark.png" alt="DuupFlow" width={64} height={64} className="h-7 w-7 object-contain" />
        <span className="text-lg font-bold tracking-tight">
          <span className="text-ink">Duup</span><span className="dash-flow">Flow</span>
        </span>
      </Link>
    </div>

    {/* Overlay */}
    {mobileOpen && (
      <div className="md:hidden fixed inset-0 z-[95] bg-black/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
    )}

    {/* ===== Mobile slide-in drawer ===== */}
    <aside
      className={[
        "md:hidden fixed top-0 left-0 bottom-0 z-[100] w-[80%] max-w-[300px] flex flex-col overflow-y-auto transition-transform duration-300 ease-out",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "border-r border-line bg-surface shadow-2",
      ].join(" ")}
    >
      <div className="flex items-center justify-between px-5 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <Image src="/logo-mark.png" alt="DuupFlow" width={64} height={64} className="h-8 w-8 object-contain" />
          <span className="text-xl font-bold tracking-tight">
            <span className="text-ink">Duup</span><span className="dash-flow">Flow</span>
          </span>
        </div>
        <Button variant="secondary" iconOnly onClick={() => setMobileOpen(false)} aria-label={t("nav.closeLabel")}>
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2"><path d="M6 18L18 6M6 6l12 12" /></svg>
        </Button>
      </div>
      <div className="mx-4 mb-3 h-px bg-line" />

      <WorkspaceSwitcher />

      <nav className="flex-1 px-3 pb-4 space-y-0.5">
        {NAV_GROUPS.map((group, gi) => (
          <div key={gi} className="space-y-0.5">
            {gi > 0 && <div className="mx-3 my-2 h-px bg-line" />}
            {group.flatMap((item) => item.duplication
              ? item.duplication.map((s) => <NavItem key={s.href} href={s.href} label={s.label} icon={s.icon} collapsed={false} />)
              : [<NavItem key={item.href} {...item} collapsed={false} />]
            )}
          </div>
        ))}
      </nav>

      <div className="px-3 pb-6 shrink-0">
        <div className="mx-2 mb-3 h-px bg-line" />
        <BottomLink
          href="/dashboard/abonnement"
          label={t("dashboard.sidebar.abonnement")}
          collapsed={false}
          icon={<svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><rect x="1" y="4" width="22" height="16" rx="2" /><path d="M1 10h22" /></svg>}
        />
        <BottomLink
          href="/dashboard/developers"
          label="API"
          badge={t("dashboard.sidebar.nouveau")}
          collapsed={false}
          icon={<svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg>}
        />
        <ExternalBottomLink
          href="https://duupflow.firstpromoter.com/signup"
          label={t("dashboard.sidebar.affiliation")}
          collapsed={false}
          icon={<svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>}
        />
        <BottomButton label={t("dashboard.sidebar.amelioration")} collapsed={false} icon={IdeaIcon} onClick={() => { setMobileOpen(false); setIdeaOpen(true); }} />
        <BottomLink
          href="/dashboard/support"
          label={t("dashboard.sidebar.support")}
          collapsed={false}
          icon={<svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" /><line x1="12" y1="17" x2="12.01" y2="17" /></svg>}
        />

        <Link
          href="/dashboard/settings"
          className="flex items-center gap-3 px-3 py-2.5 rounded-control mt-1 border border-line bg-surface shadow-1 transition-colors hover:border-line-strong hover:bg-subtle"
        >
          <div className="h-7 w-7 rounded-control shrink-0 flex items-center justify-center bg-primary text-white">
            <UserIcon />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-ink-muted truncate leading-none mb-0.5">{displayName}</p>
            {displayAgency && <p className="text-xs text-ink-muted truncate leading-none">{displayAgency}</p>}
          </div>
          <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6" /></svg>
        </Link>

        <div className="mt-1 flex items-center gap-2">
          <button
            onClick={handleLogout}
            className="flex flex-1 items-center gap-2.5 px-3 py-1.5 rounded-control text-sm text-ink-muted hover:text-danger hover:bg-danger/5 transition-all"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
            <span>{t("dashboard.sidebar.deconnexion")}</span>
          </button>
          <ThemeToggle />
        </div>
      </div>
    </aside>

    <FeatureRequestModal open={ideaOpen} onClose={closeIdea} />
    <FastEditSoonModal />
    </>
  );
}
