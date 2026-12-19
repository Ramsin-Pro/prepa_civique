'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { buttonClasses } from '@/components/button';
import { useOnline } from '@/components/offline-banner';

/**
 * Erreur pendant l'affichage d'une page (API injoignable, coupure du réseau au chargement). Jamais d'écran blanc ni de
 * message technique : ce qui se passe, et quoi faire. Hors ligne, la page se recharge seule au retour de la connexion.
 * `retry` (Next.js 16) redemande les données au serveur avant de réafficher ; `reset` seul réafficherait la même erreur.
 */
export default function ErrorPage({ reset, retry }: { error: Error; reset: () => void; retry?: () => void }) {
  const online = useOnline();
  const again = retry ?? reset;

  // Retour de la connexion : on réessaie sans attendre un toucher.
  useEffect(() => {
    const onOnline = () => again();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [again]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-20 text-center">
      <div role="alert">
        <h1 className="text-[2.125rem] leading-tight">{online ? 'Le service ne répond pas' : 'Pas de connexion internet'}</h1>
        <p className="mt-3 text-encre-doux">
          {online
            ? 'Un problème temporaire empêche d’afficher cette page. Réessayez dans un instant.'
            : 'Vérifiez le Wi-Fi ou les données mobiles. La page se chargera dès le retour de la connexion.'}
        </p>
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={again} className={buttonClasses('primary')}>
          Réessayer
        </button>
        <Link href="/" className={buttonClasses('secondary')}>
          Retour à l’accueil
        </Link>
      </div>
    </div>
  );
}
