// POST /admin/acces/envoyer — envoie le lien de confirmation par email.
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/guard";
import { canSendLink, makeLinkToken } from "@/lib/admin/gate";
import { sendBrevoEmail } from "@/lib/brevo";

export const dynamic = "force-dynamic";

function siteOrigin(req: NextRequest): string {
  if (process.env.NODE_ENV !== "production") return req.nextUrl.origin;
  return "https://www.duupflow.com";
}

export async function POST(req: NextRequest) {
  const back = (s: string) => NextResponse.redirect(new URL(`/admin/acces?s=${s}`, siteOrigin(req)), 303);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", siteOrigin(req)), 303);
  if (!isAdmin(user) || !user.email) return new NextResponse("Not found", { status: 404 });

  const allowed = canSendLink(user.id);
  if (!allowed.ok) return back("wait");

  const link = `${siteOrigin(req)}/admin/acces/valider?t=${encodeURIComponent(makeLinkToken(user.id))}`;
  // En local : le lien s'affiche dans le terminal du serveur, aucun email ne part.
  if (process.env.NODE_ENV !== "production") {
    console.log(`[admin] lien de connexion (dev, pas d'email envoyé) : ${link}`);
    return back("sent");
  }
  try {
    await sendBrevoEmail({
      to: user.email,
      toName: "Admin DuupFlow",
      subject: "🔐 Ton lien d'accès à l'espace admin DuupFlow",
      htmlContent: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#101216">
        <h2 style="margin:0 0 12px;font-size:20px">Accès à l'espace admin</h2>
        <p style="font-size:15px;line-height:1.6;color:#3a3d44">Quelqu'un (toi, normalement 🙂) demande à entrer dans l'espace admin de DuupFlow. Clique sur le bouton pour confirmer :</p>
        <p style="margin:28px 0"><a href="${link}" style="background:linear-gradient(135deg,#6366F1,#38BDF8);background-color:#6366F1;color:#fff;text-decoration:none;font-weight:600;padding:14px 26px;border-radius:12px;display:inline-block">Ouvrir l'espace admin</a></p>
        <p style="font-size:13px;line-height:1.6;color:#565b63">⏱ Valable 15 minutes, une seule fois, et uniquement dans le navigateur où tu as fait la demande.<br>
        ⚠️ Si ce n'est pas toi : ne clique pas, et change le mot de passe de ton compte DuupFlow (et active la double authentification sur ton email).</p>
      </div>`,
    });
  } catch (e) {
    console.error("[admin] email de connexion non envoyé :", (e as Error).message);
    return back("error");
  }
  return back("sent");
}
