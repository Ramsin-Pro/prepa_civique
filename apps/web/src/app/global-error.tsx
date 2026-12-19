'use client';

import { useEffect, useState } from 'react';
import './globals.css';

/**
 * Dernier recours : une erreur dans la mise en page elle-même (en-tête, pied de page). Elle remplace toute la page, d'où
 * les balises html et body. Pas de lien interne du routeur : un rechargement complet repart d'un état propre.
 */
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    // Retour de la connexion : la page se recharge seule.
    const onOnline = () => window.location.reload();
    window.addEventListener('offline', update);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', update);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  return (
    <html lang="fr">
      <body className="flex min-h-dvh flex-col bg-papier text-encre">
        <main className="mx-auto max-w-2xl px-4 py-20 text-center">
          <div role="alert">
            <h1 className="text-[2.125rem] leading-tight">{online ? 'Le service ne répond pas' : 'Pas de connexion internet'}</h1>
            <p className="mt-3">
              {online
                ? 'Un problème temporaire empêche d’afficher le site. Réessayez dans un instant.'
                : 'Vérifiez le Wi-Fi ou les données mobiles. Le site se chargera dès le retour de la connexion.'}
            </p>
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => (navigator.onLine ? window.location.reload() : reset())}
              className="inline-flex min-h-12 items-center justify-center rounded-bouton bg-sapin-700 px-5 text-courant font-bold text-white"
            >
              Réessayer
            </button>
            <a href="/" className="inline-flex min-h-12 items-center justify-center rounded-bouton border-2 border-encre px-5 text-courant font-bold">
              Retour à l’accueil
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
