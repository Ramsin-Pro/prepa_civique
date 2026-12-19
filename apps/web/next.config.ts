import { existsSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

// En local, les variables viennent du .env à la racine du dépôt ; en Docker, de l'environnement.
const repoRoot = path.join(process.cwd(), '../..');
const rootEnv = path.join(repoRoot, '.env');
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

// Adresse de l'API, figée au build. Une barre ou un « /api » final doublerait le chemin (/api/api/...).
const apiUrl = (process.env.API_INTERNAL_URL ?? 'http://localhost:4001').trim().replace(/\/+$/, '').replace(/\/api$/, '');
// Sur Vercel, une adresse manquante enverrait tous les appels vers localhost, donc des 404 : on arrête le build.
if (process.env.VERCEL && !apiUrl.startsWith('https://')) {
  throw new Error(
    "API_INTERNAL_URL manque ou n'est pas en https dans les variables Vercel (Settings > Environment Variables, case Production) : mettez l'adresse Railway de l'API, puis relancez le build.",
  );
}

// Garde-fous de la production sur Vercel (pas des aperçus) : sans adresse publique en https, les adresses canoniques,
// le plan du site et les images de partage pointeraient vers localhost ; sans PROXY_SECRET, l'API verrait tous les
// visiteurs derrière les mêmes serveurs de Vercel, et une seule personne pourrait bloquer la connexion des autres.
if (process.env.VERCEL_ENV === 'production') {
  const missing = [
    ...((process.env.PUBLIC_URL ?? '').trim().startsWith('https://') ? [] : ["PUBLIC_URL (l'adresse https du site)"]),
    ...((process.env.PROXY_SECRET ?? '').trim().length >= 32 ? [] : ['PROXY_SECRET (32 caractères au moins, le même que sur Railway)']),
  ];
  if (missing.length > 0) {
    throw new Error(`Variables Vercel manquantes ou invalides (Settings > Environment Variables, case Production) : ${missing.join(' ; ')}.`);
  }
}

// Fixé au build : en Docker, l'en-tête HSTS est posé par le reverse proxy (docs/exploitation.md). La politique de
// sécurité du contenu est posée à chaque requête par src/proxy.ts, avec un nonce (src/lib/security-headers.ts).
const https = (process.env.PUBLIC_URL ?? '').startsWith('https://');

const nextConfig: NextConfig = {
  output: 'standalone',
  // Dossier de sortie séparé possible (NEXT_DIST_DIR=.next-verif npx next build) : un build de contrôle ne touche pas
  // au dossier du serveur de développement.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  outputFileTracingRoot: repoRoot,
  turbopack: { root: repoRoot },
  poweredByHeader: false,
  async rewrites() {
    // Le navigateur appelle /api/... sur le même domaine que le site : Next.js relaie vers l'API Express.
    // Pas de CORS à gérer, et le cookie du visiteur reste propre au site.
    return [{ source: '/api/:path*', destination: `${apiUrl}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          // Aucune de ces fonctions du navigateur ne sert au site : elles restent fermées, même à un script injecté.
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
          },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
          ...(https ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }] : []),
        ],
      },
    ];
  },
};

export default nextConfig;
