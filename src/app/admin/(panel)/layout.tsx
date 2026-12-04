// L'admin lui-même : garde complète (connecté + sur la liste + confirmé par
// email) puis la coque du dashboard (barre latérale flottante).
import { requireAdmin } from "@/lib/admin/guard";
import { allProfiles, isOverdue, recentJobs } from "@/lib/admin/data";
import AdminSidebar from "@/app/admin/AdminSidebar";

export const dynamic = "force-dynamic";

export default async function AdminPanelLayout({ children }: { children: React.ReactNode }) {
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
    <div translate="no" className="app-shell notranslate flex h-screen overflow-hidden" style={{ background: "var(--app-bg)", color: "var(--app-text)" }}>
      <AdminSidebar problems={problems} adminLabel={user.email ?? "Admin"} />
      <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden relative pt-14 md:pt-0">{children}</div>
    </div>
  );
}
