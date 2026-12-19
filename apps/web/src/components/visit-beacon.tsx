'use client';

import { useEffect } from 'react';
import { trackReturnDay } from '@/lib/analytics';
import { detectChannel, rememberChannel } from '@/lib/channel';

/**
 * Mesure d'audience interne (A08) : une visite comptée par session de navigation, avec son canal d'arrivée.
 * Sans cookie ni traceur tiers ; rien n'est envoyé si la session a déjà été comptée.
 * Retour des visiteurs : la tranche du jour (premier jour, semaine, mois), une seule fois par tranche et par appareil.
 * Le back-office n'est pas compté dans le retour : ce sont les appareils de l'équipe.
 */
export function VisitBeacon() {
  useEffect(() => {
    if (!window.location.pathname.startsWith('/admin')) trackReturnDay();
    const channel = detectChannel();
    if (!rememberChannel(channel)) return;
    const path = /^\/entrainement\/([^/]+)/.exec(window.location.pathname)?.[1];
    void fetch('/api/analytics/visit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel, path }),
      keepalive: true,
    }).catch(() => undefined);
  }, []);
  return null;
}
