import { NextResponse, type NextRequest } from 'next/server';
import { trustedProxyHeaders } from '@/lib/proxy-headers';
import { NONCE_HEADER, contentSecurityPolicy, createNonce } from '@/lib/security-headers';

// Deux rôles, avant chaque requête :
// - /api/... (relayé vers l'API par next.config.ts) : on y joint l'adresse du visiteur et le secret partagé, pour que
//   les limites d'essais comptent par visiteur et non par serveur du site ;
// - les pages : une politique de sécurité du contenu avec un nonce neuf (lib/security-headers.ts).
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  return pathname === '/api' || pathname.startsWith('/api/') ? relayToApi(request) : withContentSecurityPolicy(request);
}

function relayToApi(request: NextRequest) {
  const extra = trustedProxyHeaders(request.headers.get('x-forwarded-for'));
  const headers = new Headers(request.headers);
  // Un visiteur ne doit jamais pouvoir fournir lui-même ces en-têtes.
  headers.delete('x-repere-proxy');
  headers.delete('x-repere-client-ip');
  headers.delete(NONCE_HEADER);
  if (extra) for (const [name, value] of Object.entries(extra)) headers.set(name, value);
  return NextResponse.next({ request: { headers } });
}

function withContentSecurityPolicy(request: NextRequest) {
  const nonce = createNonce();
  const policy = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV !== 'production',
    https: (process.env.PUBLIC_URL ?? '').startsWith('https://'),
  });
  // Le nonce et la politique passent dans la requête (Next.js y lit le nonce de ses scripts, la mise en page aussi),
  // puis dans la réponse (le navigateur l'applique). Un en-tête x-nonce envoyé par le visiteur est écrasé.
  const headers = new Headers(request.headers);
  headers.set(NONCE_HEADER, nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = {
  matcher: [
    '/api/:path*',
    // Toutes les pages, sauf les fichiers statiques : morceaux de Next.js, icônes, images, plan du site.
    '/((?!api/|_next/static|_next/image|icons/|favicon\\.ico|icon\\.svg|apple-icon\\.png|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml).*)',
  ],
};
