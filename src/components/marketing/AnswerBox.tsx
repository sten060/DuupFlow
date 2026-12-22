// Bloc « réponse directe » placé juste sous le H1 des articles et pages SEO :
// une question en gras + 2-3 phrases qui y répondent. Visible, rendu serveur,
// pensé pour les extraits Google et les réponses des assistants IA.

import { Card } from "@/components/ui";

export default function AnswerBox({ q, html, className = "" }: { q: string; html: string; className?: string }) {
  return (
    <Card as="aside" variant="subtle" padding="none" className={`not-prose border-l-4 border-l-primary p-5 sm:p-6 ${className}`}>
      <p className="text-base font-semibold text-ink md:text-lg">{q}</p>
      <p className="mt-2 text-base leading-relaxed text-ink [&_strong]:font-semibold" dangerouslySetInnerHTML={{ __html: html }} />
    </Card>
  );
}
