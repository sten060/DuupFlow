// Espace admin — même coque que le dashboard (RootShell, thème clair/sombre,
// barre latérale flottante). Réservé à ADMIN_USER_ID / ADMIN_EMAILS
// (lib/admin/guard) : chaque page revérifie aussi.
import "@/app/globals.css";
import RootShell, { appMetadata } from "@/app/RootShell";
import { requireAdmin } from "@/lib/admin/guard";
import { allProfiles, isOverdue, recentJobs } from "@/lib/admin/data";
import AdminSidebar from "./AdminSidebar";

export const dynamic = "force-dynamic";
export const metadata = { ...appMetadata, title: "Admin — DuupFlow", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  // Pastille rouge sur « Vue d'ensemble » : nombre de choses à regarder.
  let problems = 0;
  try {
    const [profiles, failed] = await Promise.all([
      allProfiles(),
      recentJobs({ sinceHours: 24, statuses: ["failed", "interrupted"], limit: 200 }),
    ]);
    problems = failed.length + profiles.filter(isOverdue).length;
  } catch { /* pastille absente plutôt que page cassée */ }

  return (
    <RootShell lang="fr">
      <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.setAttribute('data-theme',localStorage.getItem('duupflow_theme')||'light')}catch(e){}try{document.documentElement.setAttribute('translate','no');document.documentElement.classList.add('notranslate')}catch(e){}" }} />
      <div translate="no" className="app-shell notranslate flex h-screen overflow-hidden" style={{ background: "var(--app-bg)", color: "var(--app-text)" }}>
        <AdminSidebar problems={problems} adminLabel={user.email ?? "Admin"} />
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden relative pt-14 md:pt-0">{children}</div>
      </div>
    </RootShell>
  );
}
