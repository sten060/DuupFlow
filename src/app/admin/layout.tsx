// Racine de l'espace admin (comme le dashboard : RootShell + thème clair/sombre
// appliqué avant le paint). Deux sous-parties :
//   · (panel)/  → l'admin lui-même (garde complète + barre latérale) ;
//   · acces/    → la porte d'entrée : confirmation par email.
import "@/app/globals.css";
import RootShell, { appMetadata } from "@/app/RootShell";

export const dynamic = "force-dynamic";
export const metadata = { ...appMetadata, title: "Admin — DuupFlow", robots: { index: false, follow: false } };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <RootShell lang="fr">
      <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.setAttribute('data-theme',localStorage.getItem('duupflow_theme')||'light')}catch(e){}try{document.documentElement.setAttribute('translate','no');document.documentElement.classList.add('notranslate')}catch(e){}" }} />
      {children}
    </RootShell>
  );
}
