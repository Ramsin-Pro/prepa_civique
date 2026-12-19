import type { ReactNode } from 'react';
import type { ScenePlace } from '@/lib/types';

// Lieu d'une mise en situation (audit du 21/11/2026, R10) : un pictogramme au trait et un libellé, au-dessus de la scène.
// Les pictogrammes ne dessinent jamais de personne : un bâtiment, une mallette, un panneau, un bus, un écran.
// La liste suit celle de l'API (SCENE_PLACES, apps/api/src/seed/content.ts).

export const SCENE_PLACE_LABELS: Record<ScenePlace, string> = {
  ecole: 'À l’école',
  mairie: 'À la mairie',
  travail: 'Au travail',
  logement: 'Dans le logement ou l’immeuble',
  rue: 'Dans la rue ou un lieu public',
  transports: 'Dans les transports',
  medias: 'Sur internet ou dans les journaux',
  police: 'Au commissariat ou à la gendarmerie',
};

export const SCENE_PLACES = Object.keys(SCENE_PLACE_LABELS) as ScenePlace[];

/** Lieu connu du site, ou rien : une valeur inconnue (API plus récente que le site) n'affiche pas de bandeau. */
export function knownScenePlace(value: string | null | undefined): ScenePlace | null {
  return value && value in SCENE_PLACE_LABELS ? (value as ScenePlace) : null;
}

function Pictogram({ children, className }: { children: ReactNode; className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export function ScenePlaceIcon({ place, className = 'size-6' }: { place: ScenePlace; className?: string }) {
  switch (place) {
    // Une école : un bâtiment à toit pointu, une horloge ronde et un drapeau.
    case 'ecole':
      return (
        <Pictogram className={className}>
          <path d="M2 21h20M4 21V11l8-5 8 5v10" />
          <path d="M10 21v-4h4v4" />
          <circle cx="12" cy="11.5" r="1.5" />
          <path d="M12 6V2l3.5 1.25L12 4.5" />
        </Pictogram>
      );
    // Une mairie : un fronton et des colonnes.
    case 'mairie':
      return (
        <Pictogram className={className}>
          <path d="M3 9h18L12 4z" />
          <path d="M5.5 9v9M10 9v9M14 9v9M18.5 9v9" />
          <path d="M4 18h16M3 21h18" />
        </Pictogram>
      );
    // Le travail : une mallette.
    case 'travail':
      return (
        <Pictogram className={className}>
          <rect x="3" y="7" width="18" height="13" rx="2" />
          <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
          <path d="M3 13h18M11 13h2" />
        </Pictogram>
      );
    // Le logement : un immeuble avec ses fenêtres et sa porte.
    case 'logement':
      return (
        <Pictogram className={className}>
          <rect x="5" y="3" width="14" height="18" rx="1" />
          <path d="M8.5 7h1M14.5 7h1M8.5 11h1M14.5 11h1M8.5 15h1M14.5 15h1" />
          <path d="M10.5 21v-2.5h3V21" />
        </Pictogram>
      );
    // La rue : un panneau indicateur.
    case 'rue':
      return (
        <Pictogram className={className}>
          <path d="M12 3v18M8 21h8" />
          <path d="M12 5h6.5l2 2.5-2 2.5H12" />
          <path d="M12 12H5.5l-2 2.5 2 2.5H12" />
        </Pictogram>
      );
    // Les transports : un bus vu de face.
    case 'transports':
      return (
        <Pictogram className={className}>
          <rect x="4" y="3" width="16" height="15" rx="2.5" />
          <path d="M4 11h16M9 6h6" />
          <path d="M7.5 14.5h1M15.5 14.5h1" />
          <path d="M7.5 18v3M16.5 18v3" />
        </Pictogram>
      );
    // Internet et les journaux : un écran avec des lignes de texte.
    case 'medias':
      return (
        <Pictogram className={className}>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M7 8h10M7 12h6" />
          <path d="M12 16v4M8 20h8" />
        </Pictogram>
      );
    // Le commissariat ou la gendarmerie : un écusson marqué d'une étoile.
    case 'police':
      return (
        <Pictogram className={className}>
          <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
          <path
            d="M12 7.9l.88 2.39 2.54.1-1.99 1.57.69 2.45L12 13l-2.12 1.41.69-2.45-1.99-1.57 2.54-.1z"
            fill="currentColor"
            stroke="none"
          />
        </Pictogram>
      );
  }
}

/**
 * Bandeau du lieu, au-dessus de « La situation ». Ce n'est pas un bouton : il situe la scène, sans rien dire de la réponse.
 * Une ligne compacte, pour garder l'énoncé et les quatre réponses visibles sur un petit écran (R1).
 */
export function ScenePlaceBanner({ place, className = '' }: { place: ScenePlace; className?: string }) {
  return (
    <p className={`flex items-center gap-2.5 rounded-xl border border-ligne bg-papier px-3 py-1.5 text-petit font-bold text-encre ${className}`}>
      <ScenePlaceIcon place={place} className="size-6 flex-none text-prune-700" />
      <span>
        <span className="sr-only">Lieu de la scène : </span>
        {SCENE_PLACE_LABELS[place]}
      </span>
    </p>
  );
}
