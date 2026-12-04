// POST /admin/acces/verrouiller — retire le pass admin de ce navigateur.
import { NextRequest, NextResponse } from "next/server";
import { ADMIN_COOKIE } from "@/lib/admin/gate";

export async function POST(req: NextRequest) {
  const origin = process.env.NODE_ENV === "production" ? "https://www.duupflow.com" : req.nextUrl.origin;
  const out = NextResponse.redirect(new URL("/admin/acces?s=locked", origin), 303);
  out.cookies.set(ADMIN_COOKIE, "", { path: "/", maxAge: 0 });
  return out;
}
