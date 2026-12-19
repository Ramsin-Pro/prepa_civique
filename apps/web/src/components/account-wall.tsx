'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { trackAccountEvent, useTrackAccountView } from '@/lib/analytics';
import { safeNext } from '@/lib/navigation';
import { buttonClasses } from './button';

/** Ce qui amène l'invitation : l'essai sans compte terminé, l'examen blanc ou la révision à l'écoute. */
export type AccountWallReason = 'trial' | 'exam' | 'listen';

const plural = (count: number, singular: string, several: string) => (count > 1 ? several : singular);

/** Titre et première phrase, selon ce que la personne voulait faire. Les chiffres viennent de l'API, jamais écrits en dur. */
function wording(reason: AccountWallReason, trialQuestions: number, freeQuestionsPerTopic: number, freeExams: number) {
  const exams = `${freeExams} ${plural(freeExams, 'examen blanc complet', 'examens blancs complets')}`;
  if (reason === 'exam') {
    return {
      title: 'L’examen blanc est gratuit, avec un compte',
      body: 'Créez votre compte gratuit : vous retrouverez votre résultat et vos questions à revoir.',
    };
  }
  if (reason === 'listen') {
    return {
      title: 'La révision à l’écoute est gratuite, avec un compte',
      body: 'Créez votre compte gratuit : vous retrouverez vos réponses et vos questions à revoir.',
    };
  }
  return {
    title: 'Continuez avec un compte gratuit',
    body: `Vous avez fait vos ${trialQuestions} ${plural(trialQuestions, 'question', 'questions')} d’essai. Avec un compte gratuit, vous avez ${exams} et ${freeQuestionsPerTopic} ${plural(freeQuestionsPerTopic, 'question', 'questions')} par thème. Vos réponses sont gardées.`,
  };
}

/**
 * Invitation à créer un compte gratuit (règle du compte obligatoire au-delà de l'essai). Elle apparaît avant ce qui
 * n'est pas permis, jamais au milieu : à la place d'une nouvelle série, du bouton « Commencer l'examen blanc » ou de
 * la révision à l'écoute. Après l'inscription ou la connexion, la personne revient sur cette page (paramètre `suite`).
 */
export function AccountWall({
  reason,
  trialQuestions,
  freeQuestionsPerTopic,
  freeExams,
  returnTo,
  focus = false,
  className = '',
}: {
  reason: AccountWallReason;
  trialQuestions: number;
  freeQuestionsPerTopic: number;
  freeExams: number;
  /** Page où revenir après l'inscription ; par défaut, la page affichée. */
  returnTo?: string;
  /** Met le focus sur le titre à l'affichage (l'invitation remplace ce que la personne regardait). */
  focus?: boolean;
  className?: string;
}) {
  const pathname = usePathname();
  // Les paramètres de l'adresse (thème, filtres…) sont lus après l'affichage : la page peut être servie sans eux.
  const [search, setSearch] = useState('');
  useEffect(() => setSearch(window.location.search), []);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (focus) headingRef.current?.focus();
  }, [focus]);
  // Entonnoir du compte (P1-5) : l'invitation est vue, avec ce qui l'amène.
  useTrackAccountView({ event: 'account_wall_view', place: reason });

  const next = encodeURIComponent(safeNext(returnTo ?? `${pathname}${search}`, '/entrainement'));
  const text = wording(reason, trialQuestions, freeQuestionsPerTopic, freeExams);

  return (
    <section aria-labelledby={titleId} className={`rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-6 ${className}`}>
      <h2 ref={headingRef} id={titleId} tabIndex={-1} className="font-texte text-[1.375rem] font-bold leading-snug tracking-normal">
        {text.title}
      </h2>
      <p className="mt-2 max-w-xl">{text.body}</p>
      {/* Ce qu'on ne risque pas (audit conversion, P0-5) : le public craint les arnaques et les demandes de papiers. */}
      <p className="mt-2 max-w-xl text-encre-doux">Une adresse email et un mot de passe. Pas de carte bancaire, pas de document d’identité.</p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link
          href={`/inscription?suite=${next}`}
          onClick={() => trackAccountEvent({ event: 'account_wall_click', place: reason })}
          className={buttonClasses('primary', 'w-full sm:w-auto')}
        >
          Créer mon compte gratuit
        </Link>
        <Link href={`/connexion?suite=${next}`} className={buttonClasses('secondary', 'w-full sm:w-auto')}>
          J’ai déjà un compte
        </Link>
      </div>
    </section>
  );
}
