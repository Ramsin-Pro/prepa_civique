import type { ReactNode } from 'react';

// Icônes de navigation : un trait simple, toujours accompagné d'un libellé écrit (jamais une icône seule).

function Icon({ children, className = 'size-6' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export type NavIconName =
  | 'home'
  | 'train'
  | 'exam'
  | 'sheets'
  | 'progress'
  | 'account'
  | 'login'
  | 'glossary'
  | 'compass'
  | 'price'
  | 'group'
  | 'help'
  | 'mail'
  | 'admin'
  | 'repeat'
  | 'listen'
  | 'source'
  | 'phone'
  | 'mix'
  | 'error'
  | 'star'
  | 'sliders'
  | 'refund'
  | 'situation';

export function NavIcon({ name, className }: { name: NavIconName; className?: string }) {
  switch (name) {
    case 'situation':
      // Repère de lieu : les mises en situation se passent quelque part (R10). Jamais de personne dessinée.
      return (
        <Icon className={className}>
          <path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21z" />
          <circle cx="12" cy="9.5" r="2.5" />
        </Icon>
      );
    case 'refund':
      // Flèche de retour : l'argent revient (garantie « satisfait ou remboursé »).
      return (
        <Icon className={className}>
          <path d="M9 14L4 9l5-5" />
          <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </Icon>
      );
    case 'repeat':
      return (
        <Icon className={className}>
          <path d="M17 2l4 4-4 4" />
          <path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4" />
          <path d="M21 13v2a3 3 0 0 1-3 3H3" />
        </Icon>
      );
    case 'listen':
      return (
        <Icon className={className}>
          <path d="M11 5L6 9H2v6h4l5 4z" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
        </Icon>
      );
    case 'source':
      return (
        <Icon className={className}>
          <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
          <path d="M14 3v6h6M8 13h8M8 17h5" />
        </Icon>
      );
    case 'phone':
      return (
        <Icon className={className}>
          <rect x="6" y="2" width="12" height="20" rx="2.5" />
          <path d="M11 18h2" />
        </Icon>
      );
    case 'mix':
      return (
        <Icon className={className}>
          <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
        </Icon>
      );
    case 'error':
      return (
        <Icon className={className}>
          <circle cx="12" cy="12" r="9" />
          <path d="M15 9l-6 6M9 9l6 6" />
        </Icon>
      );
    case 'star':
      return (
        <Icon className={className}>
          <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
        </Icon>
      );
    case 'sliders':
      return (
        <Icon className={className}>
          <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
          <circle cx="16" cy="6" r="2" />
          <circle cx="10" cy="12" r="2" />
          <circle cx="18" cy="18" r="2" />
        </Icon>
      );
    case 'home':
      return (
        <Icon className={className}>
          <path d="M3 11l9-7 9 7" />
          <path d="M5 10v10h5v-6h4v6h5V10" />
        </Icon>
      );
    case 'train':
      return (
        <Icon className={className}>
          <path d="M9 11l3 3 8-8" />
          <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" />
        </Icon>
      );
    case 'exam':
      return (
        <Icon className={className}>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.5 2.5M9 2h6" />
        </Icon>
      );
    case 'sheets':
      return (
        <Icon className={className}>
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
          <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
        </Icon>
      );
    case 'progress':
      return (
        <Icon className={className}>
          <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        </Icon>
      );
    case 'account':
      return (
        <Icon className={className}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </Icon>
      );
    case 'login':
      return (
        <Icon className={className}>
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <path d="M10 17l5-5-5-5M15 12H3" />
        </Icon>
      );
    case 'glossary':
      return (
        <Icon className={className}>
          <path d="M4 7V4h16v3M9 20h6M12 4v16" />
        </Icon>
      );
    case 'compass':
      return (
        <Icon className={className}>
          <circle cx="12" cy="12" r="9" />
          <path d="M15.5 8.5l-2 5-5 2 2-5z" />
        </Icon>
      );
    case 'price':
      return (
        <Icon className={className}>
          <path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
          <circle cx="8" cy="8" r="1.5" />
        </Icon>
      );
    case 'group':
      return (
        <Icon className={className}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2 20a7 7 0 0 1 14 0M16 4.5a3.5 3.5 0 0 1 0 7M18 13.5a7 7 0 0 1 4 6.5" />
        </Icon>
      );
    case 'help':
      return (
        <Icon className={className}>
          <circle cx="12" cy="12" r="9" />
          <path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17.5v.01" />
        </Icon>
      );
    case 'mail':
      return (
        <Icon className={className}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 7l9 6 9-6" />
        </Icon>
      );
    case 'admin':
      return (
        <Icon className={className}>
          <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
        </Icon>
      );
  }
}
