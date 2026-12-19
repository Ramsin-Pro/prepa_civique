import Link from 'next/link';
import { breadcrumb, jsonLd } from '@/lib/seo';

export type Crumb = { name: string; href: string };

/**
 * Fil d'Ariane en haut des pages : on voit où l'on est et l'on remonte d'un geste. Le dernier élément est la page
 * elle-même. Les moteurs le lisent aussi (données structurées), sauf sur les pages qui ne sont pas indexées.
 */
export function Breadcrumbs({ items, structuredData = true }: { items: Crumb[]; structuredData?: boolean }) {
  const parent = items.length > 1 ? items[items.length - 2] : { name: 'Accueil', href: '/' };
  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd(breadcrumb(items.map((item) => ({ name: item.name, path: item.href }))))}
        />
      )}
      <nav aria-label="Fil d’Ariane" className="text-petit">
        {/* Sur téléphone, un seul lien de retour, gros et clair ; le chemin complet à partir de la tablette. */}
        <Link
          href={parent!.href}
          className="inline-flex min-h-11 items-center gap-1.5 font-bold text-sapin-700 underline-offset-4 hover:underline sm:hidden"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Retour : {parent!.name}
        </Link>
        <ol className="hidden flex-wrap items-center gap-x-2 gap-y-1 text-encre-doux sm:flex">
          <li>
            <Link href="/" className="inline-flex items-center gap-1.5 underline-offset-4 hover:text-sapin-700 hover:underline">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M3 11l9-7 9 7" />
                <path d="M5 10v10h14V10" />
              </svg>
              Accueil
            </Link>
          </li>
          {items.map((item, index) => {
            const last = index === items.length - 1;
            return (
              <li key={item.href} className="flex items-center gap-2">
                <span aria-hidden="true" className="text-trace">
                  ›
                </span>
                {last ? (
                  <span aria-current="page" className="font-bold text-encre">
                    {item.name}
                  </span>
                ) : (
                  <Link href={item.href} className="underline-offset-4 hover:text-sapin-700 hover:underline">
                    {item.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
