// Politique de sécurité du contenu (CSP) des pages, construite à chaque requête par src/proxy.ts avec un nonce neuf.
// Next.js lit ce nonce dans l'en-tête de la requête et le pose sur ses propres scripts ; la mise en page le lit dans
// NONCE_HEADER pour son script en ligne. Un script injecté (XSS) n'a pas le nonce : le navigateur refuse de l'exécuter.

/** En-tête de requête, interne au serveur, qui porte le nonce de la page jusqu'aux composants serveur. */
export const NONCE_HEADER = 'x-nonce';

/** Nonce imprévisible, différent à chaque page servie. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/**
 * - scripts : seulement ceux qui portent le nonce, et ceux qu'ils chargent eux-mêmes ('strict-dynamic', les morceaux
 *   de Next.js). 'self' et 'unsafe-inline' ne servent qu'aux vieux navigateurs, qui ignorent 'strict-dynamic' et le nonce ;
 * - styles : 'unsafe-inline' reste nécessaire aux attributs style de React (largeur des barres de progression…) ;
 * - images : celles du site et les data: (QR codes de l'affiche et de la double authentification) ;
 * - aucun cadre, ni dans un sens ni dans l'autre ; formulaires et balise <base> verrouillés ;
 * - développement : 'unsafe-eval' et le WebSocket du rechargement à chaud.
 */
export function contentSecurityPolicy({ nonce, dev, https }: { nonce: string; dev: boolean; https: boolean }): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self'${dev ? ' ws:' : ''}`,
    "media-src 'self' blob:",
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    ...(https ? ['upgrade-insecure-requests'] : []),
  ].join('; ');
}
