"use client";

// Barre latérale de l'espace admin — mêmes codes visuels que celle du
// dashboard (barre flottante arrondie, logo, item actif primaire + point).

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import ThemeToggle from "@/app/dashboard/components/ThemeToggle";
import { Badge, Button } from "@/components/ui";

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
    { href: "/admin/ia", label: "IA par module", icon: I(<><rect x="5" y="5" width="14" height="14" rx="2" /><rect x="9" y="9" width="6" height="6" /><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" /></>) },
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
              "flex items-center gap-3 px-3 py-2.5 rounded-control text-sm font-medium transition-all",
              active ? "bg-primary/10 text-ink ring-1 ring-inset ring-primary/20" : "text-ink-muted hover:text-ink hover:bg-subtle",
            ].join(" ")}
          >
            <span className={active ? "text-primary" : "text-ink-muted"}>{it.icon}</span>
            <span className="flex-1 leading-tight">{it.label}</span>
            {!!it.badge && (
              <Badge variant="danger">{it.badge}</Badge>
            )}
            {active && !it.badge && <span className="h-1.5 w-1.5 rounded-full shrink-0 bg-primary" />}
          </Link>
        );
      })}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5">
      <Image src="/logo-mark.png" alt="DuupFlow" width={200} height={200} className="h-9 w-auto object-contain" priority />
      <div className="leading-none">
        <span className="text-2xl font-bold tracking-tight whitespace-nowrap">
          <span className="text-ink">Duup</span><span className="dash-flow">Flow</span>
        </span>
        <span className="mt-1 block text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">Espace admin</span>
      </div>
    </div>
  );

  const bottom = (
    <div className="px-3 pb-5 shrink-0">
      <div className="mx-2 mb-3 h-px bg-line" />
      <Link href="/dashboard" className="flex items-center gap-3 px-3 py-2 rounded-control text-sm text-ink-muted hover:text-ink hover:bg-subtle transition-all">
        {I(<><line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" /></>)}
        <span>Retour à l&apos;app</span>
      </Link>
      <form action="/admin/acces/verrouiller" method="post">
        <button type="submit" title="Retire l'accès admin de ce navigateur (il faudra reconfirmer par email)" className="flex w-full items-center gap-3 px-3 py-2 rounded-control text-sm text-ink-muted hover:text-danger/80 hover:bg-danger/[0.05] transition-all">
          {I(<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>)}
          <span>Verrouiller l&apos;admin</span>
        </button>
      </form>
      <div className="mt-1 flex items-center gap-2">
        <div className="flex flex-1 items-center gap-3 px-3 py-2.5 rounded-control min-w-0 border border-line bg-surface">
          <div className="h-7 w-7 rounded-full shrink-0 flex items-center justify-center bg-primary text-white text-xs font-bold">A</div>
          <p className="text-xs font-semibold text-ink-muted truncate">{adminLabel}</p>
        </div>
        <ThemeToggle />
      </div>
    </div>
  );

  return (
    <>
      <aside
        className="hidden md:flex shrink-0 flex-col overflow-y-auto relative z-10 md:my-3 md:ml-3 rounded-card w-60 border border-line bg-surface shadow-1"
      >
        <div className="shrink-0 pt-6 pb-5 px-5">{brand}</div>
        <div className="mx-4 mb-3 shrink-0 h-px bg-line" />
        {nav}
        {bottom}
      </aside>

      {/* Mobile : barre du haut + tiroir */}
      <div className="md:hidden fixed top-0 inset-x-0 z-[90] h-14 flex items-center justify-between px-4 border-b border-line bg-surface">
        <Button variant="secondary" iconOnly onClick={() => setOpen(true)} aria-label="Menu" className="flex-col gap-[3px]">
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
          <span className="block w-4 h-0.5 bg-ink-muted rounded-full" />
        </Button>
        <span className="text-sm font-bold text-ink">Admin</span>
        <span className="w-8" />
      </div>
      {open && <div className="md:hidden fixed inset-0 z-[95] bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)} />}
      <aside
        className={["md:hidden fixed top-0 left-0 bottom-0 z-[100] w-[80%] max-w-[300px] flex flex-col overflow-y-auto transition-transform duration-300", open ? "translate-x-0" : "-translate-x-full", "border-r border-line bg-surface shadow-2"].join(" ")}
      >
        <div className="px-5 pt-5 pb-4">{brand}</div>
        <div className="mx-4 mb-3 h-px bg-line" />
        {nav}
        {bottom}
      </aside>
    </>
  );
}
