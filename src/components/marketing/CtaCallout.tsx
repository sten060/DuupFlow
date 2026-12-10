// Encadré d'appel à l'action DuupFlow, inséré dans les articles de blog et les
// pages « alternative » (thème clair Lunera). Bien visible : carte mise en
// avant (Card featured), logo, accroche en gras, bouton vers l'inscription.

import { Button, Card } from "@/components/ui";

export default function CtaCallout({
  title,
  text,
  button,
  href = "/register",
  className = "",
}: {
  /** Accroche en gras (peut être vide). */
  title?: string;
  text?: string;
  button: string;
  href?: string;
  className?: string;
}) {
  return (
    <Card
      as="aside"
      variant="featured"
      padding="none"
      className={`not-prose relative overflow-hidden p-6 sm:p-8 ${className}`}
    >
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8">
        <div className="flex gap-4">
          <img src="/logo-mark.png" alt="" className="mt-0.5 h-9 w-9 shrink-0 object-contain" />
          <p className="text-base leading-relaxed text-ink-muted md:text-base">
            {title && <strong className="font-bold text-ink">{title}</strong>}
            {title && text ? " " : null}
            {text}
          </p>
        </div>
        <Button
          href={href}
          variant="special"
          className="shrink-0 self-start sm:self-center"
        >
          {button}
        </Button>
      </div>
    </Card>
  );
}
