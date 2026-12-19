'use client';

import { useRef, useState } from 'react';
import { isAborted, send } from '@/lib/client';
import { withRetry } from '@/lib/retry';

// Libellés du bouton : « favoris » sur les fiches, « Garder » pendant une série (un mot court, à côté de « Écouter »).
const WORDINGS = {
  favoris: { off: 'Ajouter aux favoris', on: 'Dans mes favoris', hint: '' },
  garder: { off: 'Garder', on: 'Gardée', hint: ' dans mes favoris' },
} as const;

/**
 * Met une question (E09) ou une fiche (E12) de côté pour la retravailler plus tard.
 * `endpoint` reçoit PUT pour ajouter, DELETE pour retirer. `compact` : l'étoile seule sur téléphone.
 *
 * Le bouton change tout de suite ; l'envoi suit. Plusieurs touchers rapides : seul le dernier choix est envoyé, dans
 * l'ordre. Coupure : nouveaux essais automatiques (au retour de la connexion). Échec définitif : le bouton revient à
 * l'état enregistré et le dit, sans message technique.
 */
export function FavoriteButton({
  endpoint,
  initial,
  compact = false,
  wording = 'favoris',
}: {
  endpoint: string;
  initial: boolean;
  compact?: boolean;
  wording?: keyof typeof WORDINGS;
}) {
  const [favorite, setFavorite] = useState(initial);
  const [failed, setFailed] = useState(false);
  const words = WORDINGS[wording];
  // État enregistré par le serveur, état voulu par la personne, et envoi en cours (un seul à la fois).
  const saved = useRef(initial);
  const wanted = useRef(initial);
  const syncing = useRef(false);

  async function sync() {
    if (syncing.current) return;
    syncing.current = true;
    try {
      while (saved.current !== wanted.current) {
        const target = wanted.current;
        // Pas d'annulation quand la question change : un choix fait pendant une coupure part quand même au retour du réseau.
        await withRetry(() => send(target ? 'PUT' : 'DELETE', endpoint));
        saved.current = target;
      }
    } catch (error) {
      if (isAborted(error)) return;
      // Refus ou panne qui dure : on revient à ce qui est enregistré.
      wanted.current = saved.current;
      setFavorite(saved.current);
      setFailed(true);
    } finally {
      syncing.current = false;
    }
  }

  function toggle() {
    const next = !favorite;
    wanted.current = next;
    setFavorite(next);
    setFailed(false);
    void sync();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <button
        type="button"
        onClick={toggle}
        aria-pressed={favorite}
        className={`inline-flex min-h-12 items-center gap-2 rounded-full border px-4 text-petit font-bold transition-colors ${compact ? 'max-sm:min-w-12 max-sm:justify-center max-sm:px-0' : ''} ${
          favorite ? 'border-ocre-500 bg-ocre-100 text-ocre-700' : 'border-ligne bg-white text-encre-doux hover:border-ocre-500 hover:text-ocre-700'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          className="size-5"
          fill={favorite ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
        </svg>
        <span className={compact ? 'max-sm:sr-only' : undefined}>
          {favorite ? words.on : words.off}
          {words.hint && <span className="sr-only">{words.hint}</span>}
        </span>
      </button>
      <span role="status" className={failed ? 'text-petit text-brique-700' : 'sr-only'}>
        {failed ? 'Pas enregistré. Réessayez.' : ''}
      </span>
    </span>
  );
}
