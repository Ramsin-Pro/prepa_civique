import { useEffect, useRef, useState } from 'react';
import { RequestError, errorMessage, send } from './client';
import { safeNext } from './navigation';

// Départ vers le paiement (pass Premium et packs des structures), partagé par les deux formulaires de commande.
// Le paiement lui-même se fait sur la page du prestataire : tant que la personne n'y est pas arrivée, rien n'est débité.

/**
 * Pas de réponse du serveur (hors ligne, coupure, délai dépassé) : la demande a pu arriver ou non. Une annulation par
 * la page elle-même n'en est pas une.
 */
export const isNetworkError = (error: unknown) => error instanceof RequestError && error.status === 0 && error.kind !== 'aborted';

export const PAYMENT_NETWORK_ERROR =
  'La connexion a été perdue avant la page de paiement : aucun paiement n’a été fait. Vérifiez votre connexion, puis touchez à nouveau le bouton de paiement.';
const PAYMENT_PAGE_ERROR = 'La page de paiement n’a pas pu s’ouvrir. Aucun paiement n’a été fait : réessayez dans un instant.';

/**
 * Adresse de paiement renvoyée par l'API, acceptée seulement si c'est la page Stripe Checkout ou la page de paiement
 * simulé du site. Une API mal configurée ou compromise ne peut pas envoyer la personne payer ailleurs.
 * Un domaine personnalisé de Stripe Checkout devrait être ajouté ici.
 */
export function paymentUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  if (url.startsWith('/')) {
    const path = safeNext(url, '');
    return path.startsWith('/paiement/') ? path : null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'checkout.stripe.com' ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Création de la commande puis départ vers la page de paiement :
 * - un seul envoi à la fois, même si le bouton est touché deux fois avant le nouveau rendu ;
 * - coupure réseau : un message qui dit qu'aucun paiement n'a été fait, et la saisie reste en place ;
 * - retour arrière depuis la page de paiement : le navigateur peut ressortir la page telle qu'elle était (cache de
 *   navigation), bouton bloqué sur « Redirection… ». Il redevient utilisable.
 */
export function usePaymentStart(endpoint: string) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const inFlight = useRef(false);

  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      inFlight.current = false;
      setSending(false);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  async function start(body: unknown) {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError(null);
    setFields({});
    try {
      const { url } = await send<{ url: string }>('POST', endpoint, body);
      const target = paymentUrl(url);
      if (!target) throw new Error(PAYMENT_PAGE_ERROR);
      // Le bouton reste sur « Redirection… » jusqu'au départ de la page.
      window.location.assign(target);
    } catch (caught) {
      setError(isNetworkError(caught) ? PAYMENT_NETWORK_ERROR : errorMessage(caught));
      if (caught instanceof RequestError) setFields(caught.fields);
      inFlight.current = false;
      setSending(false);
    }
  }

  return { sending, error, fields, setFields, setError, start };
}
