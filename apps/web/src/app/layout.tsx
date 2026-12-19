import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible, Fraunces } from 'next/font/google';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { AccountNotices } from '@/components/auth/account-notices';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { BottomNav } from '@/components/header-menu';
import { InstallInvite } from '@/components/install-invite';
import { VisitBeacon } from '@/components/visit-beacon';
import { NONCE_HEADER } from '@/lib/security-headers';
import { publicUrl } from '@/lib/seo';
import { site } from '@/lib/site';
import './globals.css';

// Titres : Fraunces, serif chaleureuse et sérieuse. Texte : Atkinson Hyperlegible, conçue pour la lisibilité.
const fraunces = Fraunces({ subsets: ['latin'], axes: ['opsz'], variable: '--font-fraunces', display: 'swap' });
const atkinson = Atkinson_Hyperlegible({
  subsets: ['latin'],
  weight: ['400', '700'],
  style: ['normal', 'italic'],
  variable: '--font-atkinson',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(publicUrl),
  title: { default: `${site.name} · ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  openGraph: { type: 'website', locale: 'fr_FR', siteName: site.name, title: `${site.name} · ${site.tagline}`, description: site.description },
  twitter: { card: 'summary_large_image', title: `${site.name} · ${site.tagline}`, description: site.description },
};

export const viewport: Viewport = { themeColor: '#1f5e4b' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Nonce de la politique de sécurité du contenu (src/proxy.ts) : sans lui, le navigateur refuserait le script en ligne.
  // Le lire rend chaque page dynamique, ce qui est voulu : une page figée au build aurait le même nonce pour tous.
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  return (
    <html lang="fr" className={`${fraunces.variable} ${atkinson.variable}`}>
      <body className="flex min-h-dvh flex-col">
        {/* Fenêtre d'installation du téléphone mise de côté dès l'analyse de la page, avant le démarrage de React : sans
            cela, Chrome peut l'annoncer trop tôt et l'invitation (InstallInvite) ne la verrait jamais. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: "addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__repereInstallation=e})",
          }}
        />
        <a
          href="#contenu"
          className="sr-only rounded-bouton bg-encre px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
        >
          Aller au contenu
        </a>
        <SiteHeader />
        {/* Compte créé (une fois) et adresse email à confirmer (décision n° 31). */}
        <AccountNotices />
        {/* Ajout à l'écran d'accueil du téléphone, une seule fois, à partir de la deuxième visite (P2-8). */}
        <InstallInvite />
        <main id="contenu" className="flex-1">
          {children}
        </main>
        <SiteFooter />
        <BottomNav />
        <VisitBeacon />
      </body>
    </html>
  );
}
