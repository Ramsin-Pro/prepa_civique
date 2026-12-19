import type { MetadataRoute } from 'next';
import { site } from '@/lib/site';

// Installation sur l'écran d'accueil du téléphone (PWA, §13 : pas d'application native ; audit du 21/11/2026, P2-8).
// Critères d'installation de Chrome : nom, icônes PNG de 192 et 512 px, start_url, affichage « standalone ». Pas de
// service worker : le site ne fonctionne pas hors ligne, et rien n'est mis en cache par le navigateur pour lui.
// Les PNG viennent de docs/stripe/icone-stripe-512.png ; la version « maskable » garde le dessin dans la zone sûre
// (le téléphone peut découper l'icône en cercle ou en goutte). L'icône de l'iPhone est app/apple-icon.png.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: `${site.name} · ${site.tagline}`,
    short_name: site.name,
    description: site.description,
    lang: 'fr',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#faf7f0',
    theme_color: '#1f5e4b',
    categories: ['education'],
    icons: [
      { src: '/icons/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icone-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
  };
}
