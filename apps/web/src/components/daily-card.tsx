'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { buttonClasses } from './button';
import { ArrowRightIcon, CheckIcon } from './icons';

/** Date du jour sur l'appareil (AAAA-MM-JJ), pour savoir si les questions du jour sont faites. */
export const localDay = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

export const dailyKey = (pathSlug: string) => `repere:jour:${pathSlug}`;

/** Marque les questions du jour comme faites, sur cet appareil. */
export function markDailyDone(pathSlug: string) {
  try {
    localStorage.setItem(dailyKey(pathSlug), localDay());
  } catch {
    // Stockage indisponible : la carte proposera de nouveau les questions, sans conséquence.
  }
}

/**
 * « Les 5 questions du jour » (audit du 21/11/2026, R7) : quoi faire quand on a trois minutes. Pas un « défi » :
 * rien à perdre, aucun compteur de jours d'affilée, aucun message si la personne n'est pas venue.
 */
export function DailyCard({ pathSlug, toReview }: { pathSlug: string; toReview: number }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    try {
      setDone(localStorage.getItem(dailyKey(pathSlug)) === localDay());
    } catch {
      setDone(false);
    }
  }, [pathSlug]);

  const href = `/entrainement/${pathSlug}/du-jour`;
  return (
    <section
      aria-labelledby={`jour-${pathSlug}`}
      className="flex flex-col items-start gap-4 rounded-carte border-2 border-ocre-500 bg-white p-5 shadow-carte sm:flex-row sm:items-center sm:justify-between"
    >
      <div>
        <h2 id={`jour-${pathSlug}`} className="font-texte text-[1.1875rem] font-bold tracking-normal">
          Les 5 questions du jour
        </h2>
        <p className="mt-1 text-encre-doux">
          {done ? (
            <span className="inline-flex items-center gap-2">
              <CheckIcon className="size-5 flex-none text-sapin-700" />
              Fait aujourd’hui. Vous pouvez continuer si vous voulez.
            </span>
          ) : toReview >= 5 ? (
            'Aujourd’hui : 5 questions à revoir · environ 3 minutes'
          ) : (
            'D’abord celles à revoir, puis des nouvelles · environ 3 minutes'
          )}
        </p>
      </div>
      <Link href={href} className={buttonClasses(done ? 'secondary' : 'primary', 'flex-none')}>
        {done ? 'En refaire 5' : 'Commencer'}
        <ArrowRightIcon className="size-5" />
      </Link>
    </section>
  );
}
