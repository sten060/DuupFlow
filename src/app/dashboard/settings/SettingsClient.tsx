"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";
import { useTranslation } from "@/lib/i18n/context";
import { hasProFeatures, type PaidPlan } from "@/lib/plans";
import GoogleDriveCard from "./GoogleDriveCard";
import { Badge, Button, Card as DsCard, Input, Select, type BadgeVariant } from "@/components/ui";

type Invitation = {
  id: string;
  guest_email: string;
  status: string;
  guest_name?: string;
};

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-xs font-semibold tracking-[0.14em] uppercase text-ink-muted mb-4">
      {children}
    </h2>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <DsCard>{children}</DsCard>
  );
}

// FAQ_ITEMS moved inside FAQSection to use t()

function FAQSection() {
  const { t } = useTranslation();
  const [open, setOpen] = useState<number | null>(null);
  const FAQ_ITEMS = [
    { q: t("dashboard.settings.faq1Q"), a: t("dashboard.settings.faq1A") },
    { q: t("dashboard.settings.faq2Q"), a: t("dashboard.settings.faq2A") },
    { q: t("dashboard.settings.faq3Q"), a: t("dashboard.settings.faq3A") },
    { q: t("dashboard.settings.faq4Q"), a: t("dashboard.settings.faq4A") },
    { q: t("dashboard.settings.faq5Q"), a: t("dashboard.settings.faq5A") },
  ];
  return (
    <div>
      <SectionTitle>{t("dashboard.settings.faqTitle")}</SectionTitle>
      <Card>
        <div className="space-y-1">
          {FAQ_ITEMS.map((item, i) => (
            <div key={i}>
              <button
                onClick={() => setOpen(open === i ? null : i)}
                className="w-full flex items-center justify-between gap-3 py-3 text-left transition"
              >
                <span className="text-sm font-medium text-ink-muted">{item.q}</span>
                <svg
                  viewBox="0 0 16 16"
                  className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform ${open === i ? "rotate-180" : ""}`}
                  fill="none" stroke="currentColor" strokeWidth="2.5"
                >
                  <path d="M3 6l5 5 5-5" />
                </svg>
              </button>
              {open === i && (
                <p className="pb-3 text-sm text-ink-muted leading-relaxed">
                  {item.a}
                </p>
              )}
              {i < FAQ_ITEMS.length - 1 && (
                <div className="h-px bg-line" />
              )}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════ */

export default function SettingsClient({
  initialFirstName,
  initialAgencyName,
  isGuest,
  plan,
  invitations,
  userEmail,
  inviteLimit = 3,
}: {
  initialFirstName: string;
  initialAgencyName: string;
  isGuest: boolean;
  plan: PaidPlan | null;
  invitations: Invitation[];
  userEmail?: string;
  inviteLimit?: number;
}) {
  const { t, locale, setLocale } = useTranslation();
  const router = useRouter();
  const supabase = createClient();

  const [firstName, setFirstName] = useState(initialFirstName);
  const [agencyName, setAgencyName] = useState(initialAgencyName);
  const [email, setEmail] = useState(userEmail ?? "");
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [guestEmail, setGuestEmail] = useState("");
  // Rôle de l'invité : VA (accès limité aux créateurs assignés) par défaut.
  const [inviteRole, setInviteRole] = useState<"va" | "manager">("va");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteMsg, setInviteMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [localInvitations, setLocalInvitations] = useState<Invitation[]>(invitations);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!firstName.trim()) return;
    setProfileLoading(true);
    setProfileMsg(null);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setProfileLoading(false); return; }

    // 1) Name + agency — same as before.
    const { error: profileErr } = await supabase
      .from("profiles")
      .update({ first_name: firstName.trim(), agency_name: agencyName.trim() })
      .eq("id", user.id);
    if (profileErr) {
      setProfileMsg({ type: "err", text: t("dashboard.settings.profileError") });
      setProfileLoading(false);
      return;
    }

    // 2) Email change — only when it actually changed. We go through Supabase's
    // confirmation flow (auth.updateUser): a link is sent to the NEW address and
    // the email only switches once the user clicks it. Login here is magic-link
    // only, so this is essential — a typo can never lock the user out, and the
    // current email keeps working until the new one is confirmed. The link lands
    // on /auth/callback, which exchanges the code and refreshes the session with
    // the new email.
    const newEmail = email.trim().toLowerCase();
    const currentEmail = (userEmail ?? "").trim().toLowerCase();
    if (newEmail && newEmail !== currentEmail) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
        setProfileMsg({ type: "err", text: t("dashboard.settings.emailInvalid") });
        setProfileLoading(false);
        return;
      }
      const { error: emailErr } = await supabase.auth.updateUser(
        { email: newEmail },
        { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard/settings` },
      );
      if (emailErr) {
        const inUse = /already|registered|exists|taken/i.test(emailErr.message);
        setProfileMsg({
          type: "err",
          text: t(inUse ? "dashboard.settings.emailInUse" : "dashboard.settings.emailError"),
        });
        setProfileLoading(false);
        return;
      }
      setProfileMsg({ type: "ok", text: t("dashboard.settings.emailConfirmSent", { email: newEmail }) });
      setProfileLoading(false);
      router.refresh();
      return;
    }

    // 3) No email change.
    setProfileMsg({ type: "ok", text: t("dashboard.settings.profileUpdated") });
    setProfileLoading(false);
    router.refresh();
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!guestEmail.trim()) return;
    setInviteLoading(true);
    setInviteMsg(null);
    const res = await fetch("/api/team/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ guestEmail: guestEmail.trim(), role: inviteRole }),
    });
    const data = await res.json();
    if (res.ok) {
      setInviteMsg({ type: "ok", text: t("dashboard.settings.inviteSent", { email: guestEmail.trim() }) });
      setLocalInvitations((prev) => [...prev, { id: "pending-" + Date.now(), guest_email: guestEmail.trim(), status: "pending" }]);
      setGuestEmail("");
    } else {
      setInviteMsg({ type: "err", text: data.error ?? t("dashboard.settings.inviteError") });
    }
    setInviteLoading(false);
  }

  async function removeInvitation(id: string) {
    const res = await fetch("/api/team/remove", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invitationId: id }),
    });
    if (res.ok) setLocalInvitations((prev) => prev.filter((inv) => inv.id !== id));
  }

  const activeInvitations = localInvitations.filter((i) => i.status !== "removed");
  const canInvite = !isGuest && hasProFeatures(plan) && activeInvitations.length < inviteLimit;
  // Identité visuelle par plan — alignée sur /dashboard/abonnement (AbonnementClient).
  const planLabel = plan === "agency" ? t("plans.agency") : plan === "starter" ? "Starter" : plan === "solo" ? "Solo" : plan === "pro" ? "Pro" : null;
  const planVariant: BadgeVariant = plan === "pro" ? "accent" : plan === "starter" ? "neutral" : "primary";

  return (
    <div className="p-8 max-w-5xl">
      {/* Header */}
      <div className="mb-8">
        <p className="text-xs font-medium text-ink-muted tracking-[0.14em] uppercase mb-1.5">{t("dashboard.home.dashboard")}</p>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold text-ink tracking-tight">{t("dashboard.settings.title")}</h1>
          {planLabel && (
            <Badge variant={planVariant}>Plan {planLabel}</Badge>
          )}
        </div>
      </div>

      <div className="space-y-6">

        {/* Profile + FAQ side by side */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Profile */}
          <div>
            <SectionTitle>{t("dashboard.settings.profileSection")}</SectionTitle>
            <Card>
              <form onSubmit={saveProfile} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-ink-muted mb-1.5">{t("dashboard.settings.firstNameLabel")}</label>
                    <Input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-ink-muted mb-1.5">
                      {isGuest ? t("dashboard.settings.agencyLabelGuest") : t("dashboard.settings.agencyLabel")}
                    </label>
                    <Input
                      type="text"
                      value={agencyName}
                      onChange={(e) => setAgencyName(e.target.value)}
                      disabled={isGuest}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-ink-muted mb-1.5">{t("dashboard.settings.emailLabel")}</label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <p className="mt-1.5 text-xs text-ink-muted">{t("dashboard.settings.emailHint")}</p>
                </div>
                {profileMsg && (
                  <p className={`text-xs px-3 py-2 rounded-control ${profileMsg.type === "ok" ? "text-success bg-success/[0.08] border border-success/20" : "text-danger bg-danger/[0.08] border border-danger/20"}`}>
                    {profileMsg.text}
                  </p>
                )}
                <div className="flex justify-end">
                  <Button type="submit" loading={profileLoading}>
                    {profileLoading ? t("dashboard.settings.saving") : t("dashboard.settings.save")}
                  </Button>
                </div>
              </form>
            </Card>

            {/* Language */}
            <div className="mt-6">
              <SectionTitle>{t("dashboard.settings.languageSection")}</SectionTitle>
              <Card>
                <p className="text-xs text-ink-muted mb-4 leading-relaxed">
                  {t("dashboard.settings.languageDesc")}
                </p>
                <div className="flex gap-1 rounded-control bg-subtle p-1">
                  {(["fr", "en"] as const).map((lng) => {
                    const active = locale === lng;
                    return (
                      <button
                        key={lng}
                        type="button"
                        onClick={() => setLocale(lng)}
                        aria-pressed={active}
                        className={`flex-1 rounded-control px-4 py-2 text-sm font-semibold transition ${
                          active ? "bg-surface text-ink shadow-1" : "text-ink-muted hover:text-ink"
                        }`}
                      >
                        {lng === "fr" ? "Français" : "English"}
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>

          {/* FAQ */}
          <FAQSection />
        </div>

        {/* Team (Pro / Agence hosts only) */}
        {!isGuest && hasProFeatures(plan) && (
          <div>
            <SectionTitle>
              {t("dashboard.settings.teamSection")}{" "}
              <span className="normal-case text-ink-muted font-normal tracking-normal ml-1">
                — {activeInvitations.length}/{inviteLimit} {t("dashboard.settings.teamMembers")}
              </span>
            </SectionTitle>
            <Card>
              {activeInvitations.length > 0 && (
                <div className="space-y-2 mb-5">
                  {activeInvitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-control border border-line bg-surface px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-7 w-7 rounded-full border flex items-center justify-center text-xs font-bold shrink-0 ${
                            inv.status === "accepted" ? "border-success/25 bg-success/15 text-success" : "border-primary/20 bg-primary/10 text-primary"
                          }`}
                        >
                          {(inv.guest_name ?? inv.guest_email)[0].toUpperCase()}
                        </div>
                        <div>
                          <p className="text-xs font-medium text-ink-muted">{inv.guest_name ?? inv.guest_email}</p>
                          <p className="text-xs text-ink-muted">{inv.guest_email}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge variant={inv.status === "accepted" ? "success" : "warning"}>
                          {inv.status === "accepted" ? t("dashboard.settings.invited") : t("dashboard.settings.pending")}
                        </Badge>
                        <Button
                          variant="secondary"
                          iconOnly
                          onClick={() => removeInvitation(inv.id)}
                          title={t("dashboard.settings.removeInvite")}
                          aria-label={t("dashboard.settings.removeInvite")}
                        >
                          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M2 4h12M5 4V2h6v2M6 7v5M10 7v5M3 4l1 10h8l1-10H3z" />
                          </svg>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {canInvite ? (
                <form onSubmit={sendInvite} className="flex gap-3">
                  <Input
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder={t("dashboard.settings.invitePlaceholder")}
                    className="flex-1"
                  />
                  <Select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value === "manager" ? "manager" : "va")}
                    aria-label={t("dashboard.workspaces.roleLabel")}
                    className="w-auto shrink-0"
                  >
                    <option value="va">{t("dashboard.workspaces.roleVa")}</option>
                    <option value="manager">{t("dashboard.workspaces.roleManager")}</option>
                  </Select>
                  <Button
                    type="submit"
                    disabled={inviteLoading || !guestEmail.trim()}
                    loading={inviteLoading}
                    className="shrink-0"
                  >
                    {inviteLoading ? t("dashboard.settings.inviting") : t("dashboard.settings.inviteButton")}
                  </Button>
                </form>
              ) : (
                <p className="text-xs text-ink-muted text-center py-2">{t("dashboard.settings.teamLimitReached", { max: inviteLimit })}</p>
              )}
              {inviteMsg && (
                <p className={`mt-3 text-xs px-3 py-2 rounded-control ${inviteMsg.type === "ok" ? "text-success bg-success/[0.08] border border-success/20" : "text-danger bg-danger/[0.08] border border-danger/20"}`}>
                  {inviteMsg.text}
                </p>
              )}
              <p className="mt-4 text-xs text-ink-muted leading-relaxed">
                {t("dashboard.settings.teamInviteInfo")}
              </p>
              <a
                href="/dashboard/workspaces"
                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                {t("dashboard.workspaces.manageRolesLink")}
              </a>
            </Card>
          </div>
        )}

        {/* Starter / Solo — no members notice */}
        {!isGuest && (plan === "starter" || plan === "solo") && (
          <div>
            <SectionTitle>{t("dashboard.settings.teamSection")}</SectionTitle>
            <Card>
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-control flex items-center justify-center shrink-0 mt-0.5 border border-accent/20 bg-accent/10">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-accent" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink-muted mb-1">{t("dashboard.settings.soloNoInvite")}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {t("dashboard.settings.soloNoInviteDesc")}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Google Drive : export des variantes depuis Claude (MCP) */}
        <GoogleDriveCard />

        {/* Guest notice */}
        {isGuest && (
          <div>
            <SectionTitle>{t("dashboard.settings.workspace")}</SectionTitle>
            <Card>
              <div className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-control flex items-center justify-center shrink-0 mt-0.5 border border-primary/20 bg-primary/10">
                  <svg viewBox="0 0 24 24" className="h-4 w-4 text-primary" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                  </svg>
                </div>
                <div>
                  <p className="text-sm font-medium text-ink-muted mb-1">{t("dashboard.settings.guestNotice")}</p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {t("dashboard.settings.guestNoticeDesc")}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        )}

      </div>
    </div>
  );
}
