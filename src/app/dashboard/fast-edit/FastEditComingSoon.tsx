"use client";

// Fast Edit fermé aux users : même message que la fenêtre de la sidebar,
// pour qui arrive par l'URL.
import Link from "next/link";
import { useTranslation } from "@/lib/i18n/context";
import { Badge, Card, buttonClasses } from "@/components/ui";

export default function FastEditComingSoon() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-2xl py-16">
      <Card padding="lg" className="text-center">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-card bg-primary/10 text-2xl">🚧</div>
        <div className="mt-4 flex items-center justify-center gap-2">
          <h1 className="text-2xl font-bold text-ink">Fast Edit</h1>
          <Badge variant="accent">{t("fastEdit.newBadge")}</Badge>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{t("fastEdit.soonBody")}</p>
        <Link href="/dashboard" className={buttonClasses({ variant: "secondary", className: "mt-6" })}>{t("fastEdit.soonBack")}</Link>
      </Card>
    </div>
  );
}
