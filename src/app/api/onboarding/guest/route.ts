import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { cookies } from "next/headers";
import { getServerT } from "@/lib/i18n/server";

export async function POST(req: NextRequest) {
  const t = await getServerT();
  // Le compte invité est TOUJOURS celui qui est connecté. Avant, l'id venait du
  // corps de la requête, sans connexion exigée : avec un lien d'invitation
  // valide, on pouvait transformer le compte de N'IMPORTE QUI en invité de son
  // équipe (et lui faire perdre son propre plan).
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: t("errors.auth.notAuthenticated") }, { status: 401 });
  }
  const userId = user.id;
  const { firstName } = (await req.json().catch(() => ({}))) as { firstName?: string };

  if (!firstName || typeof firstName !== "string") {
    return NextResponse.json({ error: t("errors.team.dataMissing") }, { status: 400 });
  }

  // Get invite token from cookie
  const cookieStore = await cookies();
  const inviteToken = cookieStore.get("invite_token")?.value;

  if (!inviteToken) {
    return NextResponse.json({ error: t("errors.team.inviteTokenNotFound") }, { status: 400 });
  }

  const adminClient = createAdminClient();

  // Find the invitation
  const { data: invitation, error: invErr } = await adminClient
    .from("team_invitations")
    .select("id, host_user_id, status")
    .eq("token", inviteToken)
    .single();

  if (invErr || !invitation) {
    return NextResponse.json({ error: t("errors.team.inviteNotFoundOrExpired") }, { status: 404 });
  }

  if (invitation.status !== "pending") {
    return NextResponse.json({ error: t("errors.team.inviteUsed") }, { status: 400 });
  }

  // Create guest profile linked to host
  const { error: profileErr } = await adminClient.from("profiles").upsert({
    id: userId,
    first_name: firstName.trim(),
    agency_name: "", // guest uses host's agency name at display time
    host_user_id: invitation.host_user_id,
    is_guest: true,
  });

  if (profileErr) {
    return NextResponse.json({ error: t("errors.team.profileCreateFailed") }, { status: 500 });
  }

  // Update invitation status
  await adminClient
    .from("team_invitations")
    .update({ status: "accepted", guest_user_id: userId, accepted_at: new Date().toISOString() })
    .eq("token", inviteToken)
    .eq("status", "pending");

  // Clear the invite token cookie
  cookieStore.delete("invite_token");

  return NextResponse.json({ ok: true });
}
