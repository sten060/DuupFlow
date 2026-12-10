"use client";

import Link from "@/components/LocaleLink";
import { useTranslation } from "@/lib/i18n/context";
import { Badge } from "@/components/ui";
import { NavPill, Footer } from "@/components/landing/shell";

const LAST_UPDATED = { fr: "19 mars 2026", en: "March 19, 2026" } as const;

export default function PrivacyPage() {
  const { t, locale } = useTranslation();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <NavPill />

      <main className="max-w-4xl mx-auto px-6 pb-16 pt-32 sm:pt-40">
        {/* Title */}
        <div className="mb-12">
          <Badge variant="primary" className="mb-4">
            {t("legal.lastUpdated")} {LAST_UPDATED[locale]}
          </Badge>
          <h1 className="text-4xl font-bold text-ink mb-3">{t("legal.privacyPageTitle")}</h1>
          <p className="text-ink-muted text-base max-w-2xl">
            {t("legal.privacyPageSubtitle")}
          </p>
        </div>

        {locale === "fr" ? <PrivacyFr /> : <PrivacyEn />}

        {/* Footer nav */}
        <div className="mt-16 pt-8 border-t border-line flex flex-wrap gap-4 text-sm text-ink-muted">
          <Link href="/" className="hover:text-ink transition">{t("legal.backToHome")}</Link>
          <Link href="/legal/terms" className="hover:text-ink transition">{t("legal.cguTitle")}</Link>
          <Link href="/legal" className="hover:text-ink transition">{t("legal.title")}</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}

/* Version française (texte de référence). */
function PrivacyFr() {
  return (
    <div className="space-y-10 text-ink leading-relaxed">

      {/* 1 */}
      <Section title="1. Identité du responsable de traitement">
        <p>
          Le service DuupFlow est édité et exploité par <strong className="text-ink">DuupFlow</strong> (ci-après «&nbsp;nous&nbsp;», «&nbsp;notre&nbsp;» ou «&nbsp;la Société&nbsp;»).
        </p>
        <p>
          Pour toute question relative à vos données personnelles, vous pouvez nous contacter à l&apos;adresse : <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>
        </p>
      </Section>

      {/* 2 */}
      <Section title="2. Données collectées et finalités">
        <p>Nous collectons uniquement les données nécessaires au bon fonctionnement du service :</p>
        <Table
          headers={["Donnée", "Source", "Finalité", "Base légale"]}
          rows={[
            ["Adresse e-mail", "Inscription / Google OAuth", "Création de compte, authentification, communications transactionnelles", "Exécution du contrat"],
            ["Prénom", "Formulaire d'onboarding", "Personnalisation de l'interface et des communications", "Exécution du contrat"],
            ["Nom de l'agence", "Formulaire d'onboarding", "Identification de l'espace de travail", "Exécution du contrat"],
            ["Données de paiement", "Stripe (tiers)", "Traitement des abonnements — nous n'accédons pas aux numéros de carte", "Exécution du contrat"],
            ["Fichiers uploadés (vidéos, images)", "Dashboard utilisateur", "Génération des copies dupliquées", "Exécution du contrat"],
            ["Journaux de connexion (IP, User-Agent, horodatage)", "Supabase / serveur", "Sécurité, prévention de la fraude", "Intérêt légitime"],
            ["Données de navigation (cookies analytiques)", "Navigation sur le site", "Amélioration du service", "Consentement"],
          ]}
        />
      </Section>

      {/* 3 */}
      <Section title="3. Utilisation de Google Sign-In">
        <p>
          DuupFlow propose la connexion via Google (Google OAuth 2.0). Lorsque vous choisissez cette option, nous accédons uniquement aux informations suivantes depuis votre compte Google :
        </p>
        <ul className="list-disc list-inside space-y-1 ml-2 text-ink-muted">
          <li>Votre adresse e-mail</li>
          <li>Votre nom affiché (prénom / nom public)</li>
          <li>Votre photo de profil (si disponible)</li>
        </ul>
        <p className="mt-3">
          Nous <strong className="text-ink">n&apos;accédons pas</strong> à vos contacts Google, à vos e-mails, à votre agenda, ni à aucune autre donnée de votre compte Google. Nous ne revendons ni ne partageons vos informations Google avec des tiers à des fins publicitaires.
        </p>
        <p>
          Vous pouvez révoquer l&apos;accès accordé à DuupFlow à tout moment depuis votre compte Google :{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            myaccount.google.com/permissions
          </a>
        </p>
        <p>
          Notre utilisation des données Google est conforme à la{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Politique d&apos;utilisation des données des services API Google
          </a>
          , y compris les exigences relatives à l&apos;utilisation limitée.
        </p>
      </Section>

      {/* 4 */}
      <Section title="4. Sous-traitants et transferts de données">
        <p>Pour fournir le service, nous travaillons avec les sous-traitants suivants :</p>
        <Table
          headers={["Sous-traitant", "Rôle", "Pays", "Garanties"]}
          rows={[
            ["Supabase", "Base de données, authentification, stockage", "UE (AWS Frankfurt)", "Conformité RGPD, DPA disponible"],
            ["Brevo (Sendinblue)", "Envoi d'e-mails transactionnels et marketing", "France / UE", "Conformité RGPD, DPA disponible"],
            ["Stripe", "Traitement des paiements", "États-Unis", "Clauses contractuelles types (SCCs)"],
            ["Replicate", "Traitement IA des médias", "États-Unis", "Clauses contractuelles types (SCCs)"],
            ["Railway", "Hébergement de l'application", "États-Unis", "Clauses contractuelles types (SCCs)"],
          ]}
        />
        <p>
          Aucune donnée n&apos;est vendue à des tiers. Les transferts hors UE sont encadrés par des garanties appropriées (Clauses Contractuelles Types approuvées par la Commission européenne).
        </p>
      </Section>

      {/* 5 */}
      <Section title="5. Durée de conservation">
        <ul className="list-disc list-inside space-y-2 ml-2 text-ink-muted">
          <li><strong className="text-ink">Données de compte :</strong> conservées pendant toute la durée de l&apos;abonnement, puis supprimées dans un délai de 30 jours après résiliation du compte.</li>
          <li><strong className="text-ink">Fichiers médias uploadés :</strong> conservés le temps du traitement, puis supprimés automatiquement selon la politique de nettoyage du service.</li>
          <li><strong className="text-ink">Données de facturation :</strong> conservées 10 ans conformément aux obligations légales françaises (Code de commerce).</li>
          <li><strong className="text-ink">Journaux de connexion :</strong> conservés 12 mois maximum.</li>
        </ul>
      </Section>

      {/* 6 */}
      <Section title="6. Vos droits (RGPD)">
        <p>Conformément au Règlement Général sur la Protection des Données (UE) 2016/679, vous disposez des droits suivants :</p>
        <ul className="list-disc list-inside space-y-2 ml-2 text-ink-muted">
          <li><strong className="text-ink">Droit d&apos;accès</strong> — obtenir une copie de vos données personnelles.</li>
          <li><strong className="text-ink">Droit de rectification</strong> — corriger des données inexactes.</li>
          <li><strong className="text-ink">Droit à l&apos;effacement</strong> («&nbsp;droit à l&apos;oubli&nbsp;») — demander la suppression de vos données.</li>
          <li><strong className="text-ink">Droit à la portabilité</strong> — recevoir vos données dans un format structuré.</li>
          <li><strong className="text-ink">Droit d&apos;opposition</strong> — vous opposer à certains traitements fondés sur l&apos;intérêt légitime.</li>
          <li><strong className="text-ink">Droit à la limitation du traitement</strong> — suspendre l&apos;utilisation de vos données dans certains cas.</li>
        </ul>
        <p className="mt-3">
          Pour exercer ces droits, contactez-nous à{" "}
          <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>.
          Nous répondrons dans un délai de 30 jours. Vous disposez également du droit d&apos;introduire une réclamation auprès de la{" "}
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">CNIL</a>.
        </p>
      </Section>

      {/* 7 */}
      <Section title="7. Cookies et traceurs">
        <p>Nous utilisons les cookies suivants :</p>
        <Table
          headers={["Cookie", "Type", "Durée", "Finalité"]}
          rows={[
            ["sb-* (Supabase Auth)", "Fonctionnel", "Session / 1 an", "Maintien de la session d'authentification — obligatoire"],
            ["invite_token", "Fonctionnel", "30 minutes", "Transmission du token d'invitation pendant l'onboarding"],
            ["Cookies analytiques", "Analytique", "Selon outil", "Amélioration du service — soumis à consentement"],
          ]}
        />
        <p>
          Les cookies fonctionnels sont strictement nécessaires au fonctionnement du service et ne nécessitent pas votre consentement. Les cookies analytiques sont déposés uniquement après acceptation.
        </p>
      </Section>

      {/* 8 */}
      <Section title="8. Sécurité">
        <p>
          Nous mettons en œuvre des mesures techniques et organisationnelles appropriées pour protéger vos données contre tout accès non autorisé, toute divulgation, altération ou destruction, notamment :
        </p>
        <ul className="list-disc list-inside space-y-1 ml-2 text-ink-muted">
          <li>Chiffrement des communications via HTTPS/TLS</li>
          <li>Authentification par lien magique (magic link) sans mot de passe stocké</li>
          <li>Accès à la base de données restreint par Row Level Security (RLS)</li>
          <li>Données de paiement gérées exclusivement par Stripe (certifié PCI-DSS)</li>
        </ul>
      </Section>

      {/* 9 */}
      <Section title="9. Mineurs">
        <p>
          DuupFlow est destiné à un public adulte professionnel. Nous ne collectons pas sciemment de données personnelles concernant des personnes de moins de 16 ans. Si vous pensez qu&apos;un mineur nous a fourni des données, contactez-nous immédiatement.
        </p>
      </Section>

      {/* 10 */}
      <Section title="10. Modifications de la politique">
        <p>
          Nous nous réservons le droit de modifier la présente politique à tout moment. En cas de modification substantielle, nous vous informerons par e-mail ou via une notification dans l&apos;application au moins 15 jours avant l&apos;entrée en vigueur des changements. La date de dernière mise à jour est indiquée en haut de cette page.
        </p>
      </Section>

      {/* 11 */}
      <Section title="11. Contact">
        <p>
          Pour toute question relative à la présente politique ou à vos données personnelles :<br />
          <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>
        </p>
      </Section>
    </div>
  );
}

/* English version — translation of the French policy above. */
function PrivacyEn() {
  return (
    <div className="space-y-10 text-ink leading-relaxed">

      <Section title="1. Data controller">
        <p>
          The DuupFlow service is published and operated by <strong className="text-ink">DuupFlow</strong> (hereinafter &ldquo;we&rdquo;, &ldquo;our&rdquo; or &ldquo;the Company&rdquo;).
        </p>
        <p>
          For any question about your personal data, you can contact us at: <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>
        </p>
      </Section>

      <Section title="2. Data we collect and why">
        <p>We only collect the data needed to run the service:</p>
        <Table
          headers={["Data", "Source", "Purpose", "Legal basis"]}
          rows={[
            ["Email address", "Sign-up / Google OAuth", "Account creation, authentication, transactional emails", "Performance of the contract"],
            ["First name", "Onboarding form", "Personalising the interface and communications", "Performance of the contract"],
            ["Agency name", "Onboarding form", "Identifying the workspace", "Performance of the contract"],
            ["Payment data", "Stripe (third party)", "Processing subscriptions — we never access card numbers", "Performance of the contract"],
            ["Uploaded files (videos, images)", "User dashboard", "Generating the duplicated copies", "Performance of the contract"],
            ["Connection logs (IP, User-Agent, timestamp)", "Supabase / server", "Security, fraud prevention", "Legitimate interest"],
            ["Browsing data (analytics cookies)", "Browsing the website", "Improving the service", "Consent"],
          ]}
        />
      </Section>

      <Section title="3. Google Sign-In">
        <p>
          DuupFlow offers sign-in with Google (Google OAuth 2.0). When you choose this option, we only access the following information from your Google account:
        </p>
        <ul className="list-disc list-inside space-y-1 ml-2 text-ink-muted">
          <li>Your email address</li>
          <li>Your display name (public first / last name)</li>
          <li>Your profile picture (if available)</li>
        </ul>
        <p className="mt-3">
          We <strong className="text-ink">do not access</strong> your Google contacts, emails, calendar or any other data in your Google account. We never sell or share your Google information with third parties for advertising purposes.
        </p>
        <p>
          You can revoke DuupFlow&apos;s access at any time from your Google account:{" "}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            myaccount.google.com/permissions
          </a>
        </p>
        <p>
          Our use of Google data complies with the{" "}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
      </Section>

      <Section title="4. Processors and data transfers">
        <p>To provide the service, we work with the following processors:</p>
        <Table
          headers={["Processor", "Role", "Country", "Safeguards"]}
          rows={[
            ["Supabase", "Database, authentication, storage", "EU (AWS Frankfurt)", "GDPR compliant, DPA available"],
            ["Brevo (Sendinblue)", "Transactional and marketing emails", "France / EU", "GDPR compliant, DPA available"],
            ["Stripe", "Payment processing", "United States", "Standard Contractual Clauses (SCCs)"],
            ["Replicate", "AI media processing", "United States", "Standard Contractual Clauses (SCCs)"],
            ["Railway", "Application hosting", "United States", "Standard Contractual Clauses (SCCs)"],
          ]}
        />
        <p>
          No data is sold to third parties. Transfers outside the EU are covered by appropriate safeguards (Standard Contractual Clauses approved by the European Commission).
        </p>
      </Section>

      <Section title="5. Retention periods">
        <ul className="list-disc list-inside space-y-2 ml-2 text-ink-muted">
          <li><strong className="text-ink">Account data:</strong> kept for as long as your subscription lasts, then deleted within 30 days after the account is closed.</li>
          <li><strong className="text-ink">Uploaded media files:</strong> kept for the time needed to process them, then deleted automatically under the service&apos;s clean-up policy.</li>
          <li><strong className="text-ink">Billing data:</strong> kept for 10 years as required by French law (Commercial Code).</li>
          <li><strong className="text-ink">Connection logs:</strong> kept for 12 months maximum.</li>
        </ul>
      </Section>

      <Section title="6. Your rights (GDPR)">
        <p>Under the General Data Protection Regulation (EU) 2016/679, you have the following rights:</p>
        <ul className="list-disc list-inside space-y-2 ml-2 text-ink-muted">
          <li><strong className="text-ink">Right of access</strong> — get a copy of your personal data.</li>
          <li><strong className="text-ink">Right to rectification</strong> — correct inaccurate data.</li>
          <li><strong className="text-ink">Right to erasure</strong> (&ldquo;right to be forgotten&rdquo;) — ask us to delete your data.</li>
          <li><strong className="text-ink">Right to data portability</strong> — receive your data in a structured format.</li>
          <li><strong className="text-ink">Right to object</strong> — object to certain processing based on legitimate interest.</li>
          <li><strong className="text-ink">Right to restriction of processing</strong> — pause the use of your data in certain cases.</li>
        </ul>
        <p className="mt-3">
          To exercise these rights, contact us at{" "}
          <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>.
          We will reply within 30 days. You also have the right to lodge a complaint with the{" "}
          <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">CNIL</a>{" "}
          (the French data protection authority) or with your local supervisory authority.
        </p>
      </Section>

      <Section title="7. Cookies and trackers">
        <p>We use the following cookies:</p>
        <Table
          headers={["Cookie", "Type", "Duration", "Purpose"]}
          rows={[
            ["sb-* (Supabase Auth)", "Functional", "Session / 1 year", "Keeps you signed in — required"],
            ["invite_token", "Functional", "30 minutes", "Passes the invitation token during onboarding"],
            ["Analytics cookies", "Analytics", "Depends on the tool", "Improving the service — subject to consent"],
          ]}
        />
        <p>
          Functional cookies are strictly necessary for the service to work and do not require your consent. Analytics cookies are only set once you accept them.
        </p>
      </Section>

      <Section title="8. Security">
        <p>
          We apply appropriate technical and organisational measures to protect your data against unauthorised access, disclosure, alteration or destruction, including:
        </p>
        <ul className="list-disc list-inside space-y-1 ml-2 text-ink-muted">
          <li>Encrypted communications over HTTPS/TLS</li>
          <li>Passwordless sign-in by magic link (no stored password)</li>
          <li>Database access restricted by Row Level Security (RLS)</li>
          <li>Payment data handled exclusively by Stripe (PCI-DSS certified)</li>
        </ul>
      </Section>

      <Section title="9. Minors">
        <p>
          DuupFlow is intended for an adult, professional audience. We do not knowingly collect personal data from people under 16. If you believe a minor has given us data, please contact us immediately.
        </p>
      </Section>

      <Section title="10. Changes to this policy">
        <p>
          We may modify this policy at any time. For any material change, we will inform you by email or by an in-app notification at least 15 days before the changes take effect. The date of the last update is shown at the top of this page.
        </p>
        <p>
          This English version is a translation provided for convenience. In case of discrepancy, the French version prevails.
        </p>
      </Section>

      <Section title="11. Contact">
        <p>
          For any question about this policy or your personal data:<br />
          <a href="mailto:hello@duupflow.com" className="text-primary hover:underline">hello@duupflow.com</a>
        </p>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-lg font-semibold text-ink mb-3 pb-2 border-b border-line">{title}</h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  return (
    <div className="mt-3 overflow-x-auto rounded-card border border-line">
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-subtle">
            {headers.map((h) => (
              <th key={h} className="text-left px-4 py-2.5 text-ink-muted font-medium whitespace-nowrap">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-line">
              {row.map((cell, j) => (
                <td key={j} className={`px-4 py-2.5 text-ink-muted ${j === 0 ? "text-ink font-medium" : ""}`}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
