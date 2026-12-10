// Porte d'entrée de l'admin : « On t'envoie un lien par email ».
import Image from "next/image";
import { redirect } from "next/navigation";
import { requireAdminIdentity } from "@/lib/admin/guard";
import { hasAdminPass } from "@/lib/admin/gate";
import { Button, Card } from "@/components/ui";

export const dynamic = "force-dynamic";

function maskEmail(e: string): string {
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}${"•".repeat(Math.max(1, u.length - 2))}@${d}`;
}

const NOTES: Record<string, { tone: "ok" | "warn"; text: string }> = {
  sent: { tone: "ok", text: "📬 Lien envoyé ! Ouvre l'email et clique sur le bouton. Il est valable 15 minutes, sur ce navigateur." },
  wait: { tone: "warn", text: "⏳ Un lien vient déjà de partir. Patiente un peu avant d'en redemander un." },
  expired: { tone: "warn", text: "⌛ Ce lien a expiré (15 min). Demande-en un nouveau." },
  used: { tone: "warn", text: "🔁 Ce lien a déjà servi. Demande-en un nouveau." },
  invalid: { tone: "warn", text: "⚠️ Lien invalide. Demande-en un nouveau." },
  other: { tone: "warn", text: "⚠️ Ce lien a été envoyé pour un autre compte." },
  error: { tone: "warn", text: "⚠️ L'email n'a pas pu partir. Réessaie dans un instant." },
  locked: { tone: "ok", text: "🔒 Espace admin verrouillé sur ce navigateur." },
};

export default async function AdminAccessPage({ searchParams }: { searchParams: { s?: string } }) {
  const user = await requireAdminIdentity();
  if (await hasAdminPass(user.id)) redirect("/admin");
  const note = searchParams.s ? NOTES[searchParams.s] : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-subtle px-4 py-10 text-ink">
      <Card padding="lg" className="w-full max-w-xl sm:p-10">
        <div className="flex items-center gap-2.5">
          <Image src="/logo-mark.png" alt="DuupFlow" width={200} height={200} className="h-9 w-auto object-contain" priority />
          <div className="leading-none">
            <span className="text-2xl font-bold tracking-tight"><span className="text-ink">Duup</span><span className="dash-flow">Flow</span></span>
            <span className="mt-1 block text-xs font-bold uppercase tracking-[0.14em] text-ink-muted">Espace admin</span>
          </div>
        </div>

        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Confirme que c&apos;est bien toi</h1>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Pour protéger l&apos;espace admin, chaque entrée se confirme par email. On envoie un lien à{" "}
          <strong className="text-ink">{user.email ? maskEmail(user.email) : "ton adresse"}</strong>. Un clic, et tu es dedans pour 12 h sur ce navigateur.
        </p>

        {note && (
          <div className={`mt-6 rounded-card border px-4 py-3 text-sm text-ink ${note.tone === "ok"
            ? "border-success/25 bg-success/10"
            : "border-warning/30 bg-warning/10"}`}>
            {note.text}
          </div>
        )}

        <form action="/admin/acces/envoyer" method="post" className="mt-7">
          <Button type="submit" fullWidth>
            {searchParams.s === "sent" ? "Renvoyer le lien" : "M'envoyer le lien de connexion"}
          </Button>
        </form>

        <a href="/dashboard" className="mt-5 block text-center text-sm text-ink-muted hover:text-ink transition-colors">← Retour à l&apos;app</a>
      </Card>
    </div>
  );
}
