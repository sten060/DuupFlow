// Layout de la vitrine /design-system (développement uniquement) — voir src/app/RootShell.tsx.
import { notFound } from "next/navigation";
import RootShell, { appMetadata } from "@/app/RootShell";

export const metadata = { ...appMetadata, title: "Design system — DuupFlow", robots: { index: false, follow: false } };

export default function DesignSystemLayout({ children }: { children: React.ReactNode }) {
  // Jamais en production : 404 côté serveur, la page n'est même pas rendue.
  // (Double verrou : le middleware renvoie aussi un 404 sur /design-system.)
  if (process.env.NODE_ENV === "production") notFound();
  return <RootShell lang="fr">{children}</RootShell>;
}
