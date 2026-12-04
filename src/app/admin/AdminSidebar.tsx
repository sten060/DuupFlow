"use client";

// Barre latérale de l'espace admin — mêmes codes visuels que celle du
// dashboard (barre flottante arrondie, logo, item actif indigo + point bleu).

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import ThemeToggle from "@/app/dashboard/components/ThemeToggle";

type Item = { href: string; label: string; icon: React.ReactNode; badge?: number };

const I = (d: React.ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

export default function AdminSidebar({ problems, adminLabel }: { problems: number; adminLabel: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const items: Item[] = [
    { href: "/admin", label: "Vue d'ensemble", icon: I(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>), badge: problems },
    { href: "/admin/clients", label: "Clients", icon: I(<><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>) },
    { href: "/admin/taches", label: "Tâches", icon: I(<><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>) },
    { href: "/admin/messages", label: "Messages", icon: I(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />) },
    { href: "/admin/sante", label: "Santé serveur", icon: I(<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />) },
  ];

  const isActive = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));

  const nav = (
    <nav className="flex-1 px-3 pb-4 space-y-0.5 pt-1">
      {items.map((it) => {
        const active = isActive(it.href);
        return (
          <Link
            key={it.href}
            href={it.href}
            onClick={() => setOpen(false)}
            className={[
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all",
              active ? "text-[var(--app-text)]" : "text-[var(--app-text-faint)] hover:text-[var(--app-text-muted)] hover:bg-[var(--app-surface)]",
            ].join(" ")}
            style={active ? { background: "rgba(99,102,241,0.13)", boxShadow: "inset 0 0 0 1px rgba(99,102,241,0.22)" } : {}}
          >
            <span className={active ? "text-indigo-300" : "text-[var(--app-text-faint)]"}>{it.icon}</span>
            <span className="flex-1 leading-tight">{it.label}</span>
            {!!it.badge && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md" style={{ background: "rgba(239,68,68,0.12)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.25)" }}>
                {it.badge}
              </span>
            )}
            {active && !it.badge && <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ background: "#38BDF8", boxShadow: "0 0 5px rgba(56,189,248,0.7)" }} />}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5">
      <Image src="/logo-mark.png" alt="DuupFlow" width={200} height={200} className="h-9 w-auto object-contain" priority />
      <div className="leading-none">
        <span className="text-2xl font-extrabold tracking-tight whitespace-nowrap">
          <span className="text-[var(--app-text)]">Duup</span><span className="dash-flow">Flow</span>
        </span>
        <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--app-text-faint)]">Espace admin</span>
      </div>
    </div>
  );

  const bottom = (
    <div className="px-3 pb-5 shrink-0">
      <div className="mx-2 mb-3 h-px" style={{ background: "var(--app-border)" }} />
      <Link href="/dashboard" className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-[var(--app-text-faint)] hover:text-[var(--app-text-muted)] hover:bg-[var(--app-surface)] transition-all">
        {I(<><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></>)}
        <span>Retour à l&apos;app</span>
      </Link>
      <form action="/admin/acces/verrouiller" method="post">
        <button type="submit" title="Retire l'accès admin de ce navigateur (il faudra reconfirmer par email)" className="flex w-full items-center gap-3 px-3 py-2 rounded-lg text-sm text-[var(--app-text-faint)] hover:text-red-400/80 hover:bg-red-500/[0.05] transition-all">
          {I(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>)}
          <span>Verrouiller l&apos;admin</span>
        </button>
      </form>
      <div className="mt-1 flex items-center gap-2">
        <div className="flex flex-1 items-center gap-3 px-3 py-2.5 rounded-xl min-w-0" style={{ background: "var(--app-surface)", border: "1px solid var(--app-border)" }}>
          <div className="h-7 w-7 rounded-lg shrink-0 flex items-center justify-center text-white text-xs font-bold" style={{ background: "linear-gradient(135deg,#6366F1,#38BDF8)" }}>A</div>
          <p className="text-xs font-semibold text-[var(--app-text-muted)] truncate">{adminLabel}</p>
        </div>
        <ThemeToggle />
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="hidden md:flex shrink-0 flex-col overflow-y-auto relative z-10 md:my-3 md:ml-3 rounded-[22px] w-60"
        style={{ background: "var(--app-sidebar)", border: "1px solid var(--app-border)", boxShadow: "0 8px 30px rgba(0,0,0,0.06)", backdropFilter: "blur(20px)" }}
      >
        <div className="shrink-0 pt-6 pb-5 px-5">{brand}</div>
        <div className="mx-4 mb-3 shrink-0 h-px" style={{ background: "var(--app-border)" }} />
        {nav}
        {bottom}
      </aside>

      {/* Mobile : barre du haut + tiroir */}
      <div className="md:hidden fixed top-0 inset-x-0 z-[90] h-14 flex items-center justify-between px-4" style={{ background: "var(--app-sidebar)", borderBottom: "1px solid var(--app-border)", backdropFilter: "blur(20px)" }}>
        <button type="button" onClick={() => setOpen(true)} aria-label="Menu" className="flex flex-col items-center justify-center gap-[5px] h-9 w-9 rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-surface)]">
          <span className="block w-4 h-0.5 bg-[var(--app-text-muted)] rounded-full" />
          <span className="block w-4 h-0.5 bg-[var(--app-text-muted)] rounded-full" />
          <span className="block w-4 h-0.5 bg-[var(--app-text-muted)] rounded-full" />
        </button>
        <span className="text-sm font-bold text-[var(--app-text)]">Admin</span>
        <span className="w-9" />
      </div>
      {open && <div className="md:hidden fixed inset-0 z-[95] bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />}
      <aside
        className={["md:hidden fixed top-0 left-0 bottom-0 z-[100] w-[80%] max-w-[300px] flex flex-col overflow-y-auto transition-transform duration-300", open ? "translate-x-0" : "-translate-x-full"].join(" ")}
        style={{ background: "var(--app-sidebar)", borderRight: "1px solid var(--app-border)" }}
      >
        <div className="px-5 pt-5 pb-4">{brand}</div>
        <div className="mx-4 mb-3 h-px" style={{ background: "var(--app-border)" }} />
        {nav}
        {bottom}
      </aside>
    </>
  );
}
