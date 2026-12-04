// GET /admin/acces/valider?t=… — le clic dans l'email. Ne « grille » le lien
// que si c'est bien le compte admin connecté qui l'ouvre (un antivirus de
// messagerie qui pré-ouvre le lien ne le consomme donc pas).
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isAdmin } from "@/lib/admin/guard";
import { ADMIN_COOKIE, checkLinkToken, makePassCookie } from "@/lib/admin/gate";
import { logAdminAction } from "@/lib/admin/audit";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const origin = process.env.NODE_ENV === "production" ? "https://www.duupflow.com" : req.nextUrl.origin;
  const back = (s: string) => NextResponse.redirect(new URL(`/admin/acces?s=${s}`, origin));
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL("/login", origin));
  if (!isAdmin(user)) return new NextResponse("Not found", { status: 404 });

  const res = checkLinkToken(req.nextUrl.searchParams.get("t") ?? "", user.id, true);
  if (res !== "ok") return back(res === "other_account" ? "other" : res);

  const pass = makePassCookie(user.id);
  const out = NextResponse.redirect(new URL("/admin", origin));
  out.cookies.set(ADMIN_COOKIE, pass.value, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: pass.maxAge,
  });
  await logAdminAction({
    admin: user, action: "admin_login",
    details: { ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null, ua: req.headers.get("user-agent")?.slice(0, 160) ?? null },
  });
  return out;
}
