import Link from 'next/link';
import type { ReactNode } from 'react';
import { breadcrumb, jsonLd } from '@/lib/seo';

/**
 * En-tête compact des pages de série : « ← Quitter · thème » sur une seule ligne, pour que la question tienne
 * dans l'écran du téléphone. « Quitter » ramène au choix des thèmes du parcours. `href` est l'adresse de la page ;
 * `indexable` seulement pour les pages publiques (les thèmes) : le fil d'Ariane reste alors lu par les moteurs.
 */
export function TrainingHeader({
  pathTitle,
  pathSlug,
  title,
  href,
  indexable = false,
  children,
}: {
  pathTitle: string;
  pathSlug: string;
  title: string;
  href: string;
  indexable?: boolean;
  children?: ReactNode;
}) {
  const exit = `/entrainement?parcours=${pathSlug}`;
  return (
    <>
      {indexable && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd(
            breadcrumb([
              { name: 'Entraînement', path: '/entrainement' },
              { name: pathTitle, path: exit },
              { name: title, path: href },
            ]),
          )}
        />
      )}
      <div className="flex min-h-11 items-center gap-2 text-petit">
        <Link
          href={exit}
          className="-ml-2 inline-flex min-h-11 flex-none items-center gap-1.5 rounded-bouton px-2 font-bold text-sapin-700 underline-offset-4 hover:underline"
        >
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          Quitter<span className="sr-only"> la série et revenir aux thèmes : {pathTitle}</span>
        </Link>
        <span aria-hidden="true" className="text-trace">
          ·
        </span>
        <h1 className="min-w-0 truncate font-texte text-petit font-bold tracking-normal">{title}</h1>
      </div>
      {children && <div className="mb-1 max-w-2xl text-petit text-encre-doux">{children}</div>}
    </>
  );
}
