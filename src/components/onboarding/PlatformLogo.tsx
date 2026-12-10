/* Logos des réseaux de l'onboarding (étape « plateformes » + écran d'analyse).
   Exception design system : un logo de marque garde SES couleurs officielles
   (comme les icônes « Comment as-tu connu DuupFlow ? »). */

export type PlatformId =
  | "instagram" | "threads" | "reddit" | "tiktok" | "x"
  | "youtube" | "facebook" | "linkedin" | "snapchat" | "other";

export default function PlatformLogo({ id, className = "h-5 w-5" }: { id: PlatformId; className?: string }) {
  switch (id) {
    case "instagram":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <defs>
            <linearGradient id={`pl-ig`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#FEDA75" />
              <stop offset=".35" stopColor="#FA7E1E" />
              <stop offset=".65" stopColor="#D62976" />
              <stop offset="1" stopColor="#4F5BD5" />
            </linearGradient>
          </defs>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="url(#pl-ig)" />
          <circle cx="12" cy="12" r="4.6" fill="none" stroke="#fff" strokeWidth="2" />
          <circle cx="17.6" cy="6.4" r="1.3" fill="#fff" />
        </svg>
      );
    case "tiktok":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="#010101" />
          <g transform="translate(5.2 4.6) scale(.57)">
            <path transform="translate(-.7 .5)" fill="#25F4EE" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
            <path transform="translate(.7 -.5)" fill="#FE2C55" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
            <path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
          </g>
        </svg>
      );
    case "youtube":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="4" width="22" height="16" rx="4.5" fill="#FF0000" />
          <path d="M10 8.8v6.4l5.4-3.2z" fill="#fff" />
        </svg>
      );
    case "threads":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="#000" />
          <text x="12" y="16.6" textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff" fontFamily="Arial, sans-serif">@</text>
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="#000" />
          <g transform="translate(6 6) scale(.5)">
            <path fill="#fff" d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z" />
          </g>
        </svg>
      );
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <circle cx="12" cy="12" r="11" fill="#1877F2" />
          <path fill="#fff" d="M15.12 5.32H17V2.14A26.11 26.11 0 0 0 14.26 2c-2.72 0-4.58 1.66-4.58 4.7v2.62H6.61v3.56h3.07V23h3.68v-10.12h3.06l.46-3.56h-3.52V7.05c0-1.03.28-1.73 1.76-1.73z" transform="translate(1.2 1) scale(.9)" />
        </svg>
      );
    case "reddit":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <circle cx="12" cy="12" r="11" fill="#FF4500" />
          <ellipse cx="12" cy="13.6" rx="6.2" ry="4.3" fill="#fff" />
          <circle cx="17.4" cy="10.2" r="1.5" fill="#fff" />
          <circle cx="6.6" cy="10.2" r="1.5" fill="#fff" />
          <circle cx="15.6" cy="5.6" r="1.3" fill="#fff" />
          <path d="M12 9.4l1-4 2.6.6" fill="none" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
          <circle cx="9.7" cy="13" r="1" fill="#FF4500" />
          <circle cx="14.3" cy="13" r="1" fill="#FF4500" />
          <path d="M9.8 15.4c1.3.8 3.1.8 4.4 0" fill="none" stroke="#FF4500" strokeWidth=".9" strokeLinecap="round" />
        </svg>
      );
    case "snapchat":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="#FFFC00" />
          <path fill="#fff" stroke="#000" strokeWidth="1" strokeLinejoin="round" d="M12 4.6c2.6 0 4.2 1.9 4.2 4.3v2l1.5-.5c.4-.1.7.3.4.6-.5.5-1.3.8-1.9 1 .5 1.3 1.6 2.4 3 2.8-.1.6-.9.8-1.9 1-.1.4-.2.8-.5.9-.6.1-1.1-.2-1.9-.1-1 .2-1.6 1.2-2.9 1.2s-1.9-1-2.9-1.2c-.8-.1-1.3.2-1.9.1-.3-.1-.4-.5-.5-.9-1-.2-1.8-.4-1.9-1 1.4-.4 2.5-1.5 3-2.8-.6-.2-1.4-.5-1.9-1-.3-.3 0-.7.4-.6l1.5.5v-2c0-2.4 1.6-4.3 4.2-4.3z" />
        </svg>
      );
    case "linkedin":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="5" fill="#0A66C2" />
          <rect x="5.5" y="9.5" width="3" height="8.5" fill="#fff" />
          <circle cx="7" cy="6.6" r="1.7" fill="#fff" />
          <path fill="#fff" d="M10.5 9.5h2.9v1.2c.4-.8 1.4-1.4 2.8-1.4 2.4 0 3.3 1.5 3.3 3.8V18h-3v-4.4c0-1-.2-1.9-1.3-1.9s-1.6.8-1.6 1.9V18h-3.1z" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" className={`${className} text-ink-muted`} aria-hidden>
          <rect x="1" y="1" width="22" height="22" rx="6.5" fill="currentColor" opacity=".15" />
          <circle cx="7" cy="12" r="1.7" fill="currentColor" />
          <circle cx="12" cy="12" r="1.7" fill="currentColor" />
          <circle cx="17" cy="12" r="1.7" fill="currentColor" />
        </svg>
      );
  }
}
