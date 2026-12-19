'use client';

import { useSyncExternalStore } from 'react';

// État de la connexion de l'appareil (navigator.onLine et événements online / offline). `false` est fiable : l'appareil
// n'a plus de réseau. `true` ne garantit pas que le serveur répond : les erreurs des demandes restent affichées à part.

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

/** L'appareil a-t-il du réseau ? Vrai au rendu serveur et au premier rendu, pour un affichage identique. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

export const OFFLINE_DEFAULT = 'Pas de connexion internet. La page continuera dès le retour de la connexion.';

/**
 * Bandeau affiché seulement quand l'appareil est hors ligne. Le texte dit ce qui va se passer, et seulement ce qui est
 * vrai à cet endroit (par exemple « Vos réponses seront envoyées dès le retour de la connexion » là où elles le sont).
 */
export function OfflineBanner({ message = OFFLINE_DEFAULT, className = '' }: { message?: string; className?: string }) {
  const online = useOnline();
  // La zone reste en place, vide, pour que l'arrivée du message soit annoncée par les lecteurs d'écran.
  return (
    <div role="status" aria-live="polite" className={online ? 'sr-only' : className}>
      {!online && (
        <p className="flex items-start gap-2.5 rounded-xl border border-ocre-500/40 bg-ocre-100 px-4 py-3 text-petit font-bold text-encre">
          <svg
            viewBox="0 0 24 24"
            className="mt-0.5 size-5 flex-none text-ocre-700"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M2 2l20 20M8.5 16.5a5 5 0 017 0M5 12.9a10 10 0 015.2-2.8M19 12.9a10 10 0 00-2.2-1.6M2 8.8a15 15 0 014.2-2.6M22 8.8A15 15 0 0011 5.1" />
            <path d="M12 20h.01" />
          </svg>
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}
