// Chrome for the English-only SEO page /onlyfans-agency-tools: light "Lunera" theme,
// pill nav + footer (same as the alternative pages).

import { NavPill, Footer, SmoothScroll } from "@/components/landing/shell";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="lunera min-h-screen bg-white text-[#1a1a1a]">
      <SmoothScroll />
      <NavPill />
      <div className="pt-24 sm:pt-28">{children}</div>
      <Footer />
    </div>
  );
}
