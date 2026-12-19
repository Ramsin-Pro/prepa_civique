'use client';

import { useState } from 'react';
import { buttonClasses } from '@/components/button';
import { RequestError, send } from '@/lib/client';

export function LogoutButton({ className = '' }: { className?: string }) {
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState(false);

  async function logout() {
    setLeaving(true);
    setError(false);
    try {
      await send('POST', '/api/auth/logout');
    } catch (caught) {
      // Session déjà fermée (401) : la personne est bien déconnectée. Sinon (coupure, serveur indisponible), le cookie
      // de session est toujours là : annoncer la déconnexion laisserait le compte ouvert sur un appareil partagé.
      if (!(caught instanceof RequestError && caught.status === 401)) {
        setError(true);
        setLeaving(false);
        return;
      }
    }
    // Sur un appareil partagé : on efface l'invitation et les séries en cours, on garde la vitesse de lecture.
    try {
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('repere:') && key !== 'repere:vitesse-lecture') localStorage.removeItem(key);
      }
    } catch {
      // Stockage indisponible (navigation privée stricte) : rien à effacer.
    }
    window.location.assign('/');
  }

  return (
    <>
      <button type="button" onClick={logout} disabled={leaving} className={buttonClasses('secondary', className)}>
        {leaving ? 'Déconnexion…' : 'Se déconnecter'}
      </button>
      {error && (
        <p role="alert" className="w-full text-petit font-bold text-brique-700">
          La déconnexion n’a pas abouti : vous êtes encore connecté. Vérifiez votre connexion, puis réessayez.
        </p>
      )}
    </>
  );
}
