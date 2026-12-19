'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getJson } from '@/lib/client';
import { daysUntilExam, examProgressSentence } from '@/lib/exam-countdown';
import { withRetry } from '@/lib/retry';
import type { Answered } from '@/lib/saved-series';
import type { Me, Progress, PublicQuestion, TrainingAccess, TrainingMode } from '@/lib/types';
import { AccountWall } from './account-wall';
import { buttonClasses } from './button';
import { markDailyDone } from './daily-card';
import { CheckIcon } from './icons';
import { OfferLink } from './premium/offer-link';
import { WeekDots } from './week-dots';

// Fin d'une série d'entraînement : le bilan, ou l'écran d'une série vide. Séparés de components/quiz.tsx.

export const QUESTIONS_PER_SERIES = 10;

export const plural = (count: number, singular: string, several: string) => (count > 1 ? several : singular);

export function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-carte border border-ligne bg-white p-6 shadow-carte">{children}</div>;
}

/** Offre gratuite (E14) : les questions réservées au Premium sont annoncées clairement, sans bloquer la série en cours. */
function LockedNotice({ locked, primary = true, countdown = null }: { locked: number; primary?: boolean; countdown?: string | null }) {
  if (locked <= 0) return null;
  return (
    <div className="mt-6 rounded-carte border border-ocre-100 bg-ocre-100/50 p-5 text-left">
      <p className="font-bold">
        {locked} autre{locked > 1 ? 's' : ''} question{locked > 1 ? 's' : ''} {locked > 1 ? 'vous attendent' : 'vous attend'} avec le Premium.
      </p>
      {/* Date d'examen saisie (P2-4) : des faits, sans prédiction. */}
      {countdown && <p className="mt-1">{countdown}</p>}
      <p className="mt-1 text-petit">
        L’offre gratuite ouvre une partie des questions de chaque thème et un examen blanc. Le Premium ouvre toutes les questions et des examens
        blancs illimités, pour un paiement unique.
      </p>
      <OfferLink place="quiz" className={buttonClasses(primary ? 'primary' : 'secondary', 'mt-4 text-petit')}>
        Voir le pass Premium
      </OfferLink>
    </div>
  );
}

export function EmptySeries({ mode, locked, situations = false }: { mode: TrainingMode; locked: number; situations?: boolean }) {
  if (situations) {
    return (
      <Panel>
        <p>
          {locked > 0
            ? 'Vous avez fait toutes les mises en situation gratuites.'
            : 'Les mises en situation de ce parcours sont encore en préparation.'}
        </p>
        <LockedNotice locked={locked} />
        <Link href="/entrainement" className={buttonClasses('secondary', 'mt-4')}>
          Revenir à l’entraînement
        </Link>
      </Panel>
    );
  }
  if (mode === 'favorites') {
    return (
      <Panel>
        <h2 className="text-[1.375rem]">Pas encore de favoris</h2>
        <p className="mt-2 text-encre-doux">Pendant l’entraînement, touchez « Garder » pour mettre une question de côté. Vous la retrouverez ici.</p>
        <Link href="/entrainement" className={buttonClasses('primary', 'mt-5')}>
          S’entraîner sur un thème
        </Link>
      </Panel>
    );
  }
  if (mode === 'errors') {
    return (
      <Panel>
        <h2 className="text-[1.375rem]">Aucune erreur à revoir</h2>
        <p className="mt-2 text-encre-doux">
          Les questions que vous manquez arrivent ici. Réussissez-les une fois pour les faire sortir de la liste.
        </p>
        <Link href="/entrainement" className={buttonClasses('primary', 'mt-5')}>
          S’entraîner sur un thème
        </Link>
      </Panel>
    );
  }
  if (mode === 'review') {
    return (
      <Panel>
        <h2 className="text-[1.375rem]">Aucune question à revoir pour le moment</h2>
        <p className="mt-2 text-encre-doux">
          Les questions manquées reviennent ici. Celles que vous réussissez reviennent plus tard, à des intervalles de plus en plus longs : c’est ce
          qui permet de les retenir durablement.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/entrainement" className={buttonClasses('primary')}>
            S’entraîner sur un thème
          </Link>
          <Link href="/progression" className={buttonClasses('secondary')}>
            Voir ma progression
          </Link>
        </div>
      </Panel>
    );
  }
  return (
    <Panel>
      <p>{locked > 0 ? 'Vous avez fait toutes les questions gratuites de ce thème.' : 'Les questions de ce thème sont encore en préparation.'}</p>
      <LockedNotice locked={locked} />
      <Link href="/entrainement" className={buttonClasses('secondary', 'mt-4')}>
        Choisir un autre thème
      </Link>
    </Panel>
  );
}

/**
 * Date d'examen saisie dans « Mon suivi » et questions pas encore vues (audit du 21/11/2026, P2-4) : « Votre examen est
 * dans 21 jours. Il vous reste 171 questions à voir. » Lues seulement quand l'encart Premium s'affiche pour un compte.
 * Sans date, avec une date passée ou si l'API ne répond pas : rien.
 */
function useExamCountdown(pathSlug: string, enabled: boolean): string | null {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const { user } = await getJson<{ user: Me | null }>('/api/auth/me', {
          signal: controller.signal,
        });
        const days = daysUntilExam(user?.examDate);
        if (days === null) return;
        const { totals } = await getJson<Progress>(`/api/progress?path=${encodeURIComponent(pathSlug)}`, { signal: controller.signal });
        setText(examProgressSentence(days, Math.max(0, totals.questions - totals.seen)));
      } catch {
        // Réseau ou API indisponible, ou bilan quitté : l'encart s'affiche sans la phrase.
      }
    })();
    return () => controller.abort();
  }, [pathSlug, enabled]);
  return enabled ? text : null;
}

/** La phrase du bilan, selon la part de bonnes réponses (8 à 10, 5 à 7, 0 à 4 sur une série de 10). */
function summaryMessage(score: number, total: number): string {
  const missed = total - score;
  const good = `${score} ${plural(score, 'bonne réponse', 'bonnes réponses')} sur ${total}.`;
  if (score >= total * 0.8) {
    return `${good} ${plural(score, 'Cette question reviendra', 'Ces questions reviendront')} dans quelques jours, pour vérifier que vous ${plural(score, 'la retenez', 'les retenez')}.`;
  }
  if (score >= total * 0.5) {
    return `${good} ${missed > 1 ? `Les ${missed} autres reviennent` : 'L’autre revient'} dans vos révisions.`;
  }
  return `Vous avez vu ${total} ${plural(total, 'question et sa réponse', 'questions et leurs réponses')}. C’est le début : on apprend en se trompant.`;
}

/**
 * Bilan de série (R3) : ce qui a été vu, et quoi faire ensuite. Pas de note en gros ni de compliment ;
 * l'offre Premium n'apparaît jamais sous un score inférieur à la moitié.
 */
export function Summary({
  mode,
  sheetQuiz,
  daily,
  pathSlug,
  topicSlug,
  size,
  custom,
  questions,
  answered,
  access,
  focusItem,
  onRestart,
  onReplay,
  onView,
}: {
  mode: TrainingMode;
  /** Mini-quiz d'une fiche : on est déjà sur la fiche, la suite est le thème entier. */
  sheetQuiz: boolean;
  daily: boolean;
  pathSlug: string;
  topicSlug?: string;
  size: number;
  /** Série sur des questions précises (ids) : la suite est une série mélangée, pas les mêmes questions. */
  custom: boolean;
  questions: readonly PublicQuestion[];
  answered: Answered;
  access: TrainingAccess | null;
  focusItem: number | null;
  onRestart: () => void;
  onReplay: (missed: PublicQuestion[]) => void;
  onView: (position: number) => void;
}) {
  const items = questions.flatMap((question, position) => {
    const entry = answered[position];
    if (!entry) return [];
    const correctText = question.answers.find((answer) => answer.id === entry.result.correctAnswerId)?.text ?? '';
    return [
      {
        question,
        position,
        correct: entry.result.correct,
        correctText,
        sheet: entry.result.sheet,
      },
    ];
  });
  const total = items.length;
  const score = items.filter((item) => item.correct).length;
  const missed = items.filter((item) => !item.correct).map((item) => item.question);
  // La fiche la plus citée par les corrections de la série.
  const sheets = new Map<string, { slug: string; title: string; count: number }>();
  for (const { sheet } of items) {
    if (sheet)
      sheets.set(sheet.slug, {
        ...sheet,
        count: (sheets.get(sheet.slug)?.count ?? 0) + 1,
      });
  }
  const sheet = sheetQuiz ? null : ([...sheets.values()].sort((a, b) => b.count - a.count)[0] ?? null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Retour d'une correction rouverte : le focus revient sur la même ligne de la liste.
    const item = focusItem !== null ? listRef.current?.querySelector<HTMLButtonElement>(`[data-position="${focusItem}"]`) : null;
    if (item) {
      item.scrollIntoView({ block: 'center' });
      item.focus({ preventScroll: true });
    } else {
      headingRef.current?.focus();
    }
  }, [focusItem]);

  // Questions du jour : marquées comme faites sur cet appareil, et la semaine affichée (R7, R9).
  const [week, setWeek] = useState<Progress['week'] | null>(null);
  useEffect(() => {
    if (!daily) return;
    markDailyDone(pathSlug);
    const controller = new AbortController();
    // Hors ligne au moment du bilan : la semaine s'affiche au retour de la connexion.
    void withRetry((signal) => getJson<Progress>(`/api/progress?path=${encodeURIComponent(pathSlug)}`, { signal }), { signal: controller.signal })
      .then((progress) => setWeek(progress.week))
      .catch(() => undefined);
    return () => controller.abort();
  }, [daily, pathSlug]);

  // Série qui a épuisé l'essai sans compte : le bilan reste entier, puis l'invitation à créer un compte gratuit
  // remplace « Continuer » (une nouvelle série serait refusée).
  const trialOver = access?.trial?.remaining === 0;
  // L'encart Premium, jamais sous la moitié de bonnes réponses ; pour un compte (sans essai en cours), la date d'examen.
  const showOffer = access !== null && !access.premium && !trialOver && score * 2 >= total;
  const countdown = useExamCountdown(pathSlug, showOffer && access.locked > 0 && access.trial === null);

  let next: ReactNode;
  if (daily) {
    // Deux choix de même poids : continuer n'est pas plus « vertueux » que s'arrêter.
    next = (
      <Link href={`/entrainement/${pathSlug}/melange`} className={buttonClasses('secondary', 'w-full sm:w-auto')}>
        Continuer avec 10 questions
      </Link>
    );
  } else if (missed.length > 0) {
    next = (
      <button type="button" onClick={() => onReplay(missed)} className={buttonClasses('primary', 'w-full sm:w-auto')}>
        Revoir mes {missed.length} {plural(missed.length, 'question', 'questions')} maintenant
      </button>
    );
  } else if (custom) {
    next = (
      <Link href={`/entrainement/${pathSlug}/melange`} className={buttonClasses('primary', 'w-full sm:w-auto')}>
        Continuer avec {QUESTIONS_PER_SERIES} questions
      </Link>
    );
  } else if (sheetQuiz && topicSlug) {
    next = (
      <Link href={`/entrainement/${pathSlug}/${topicSlug}`} className={buttonClasses('primary', 'w-full sm:w-auto')}>
        Continuer avec les questions du thème
      </Link>
    );
  } else {
    next = (
      <button type="button" onClick={onRestart} className={buttonClasses('primary', 'w-full sm:w-auto')}>
        {mode === 'review'
          ? 'Continuer mes révisions'
          : mode === 'errors'
            ? 'Revoir les erreurs restantes'
            : mode === 'favorites'
              ? 'Refaire une série avec mes favoris'
              : `Continuer avec ${size} nouvelles questions`}
      </button>
    );
  }

  return (
    <div className="rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-8">
      <h2 ref={headingRef} tabIndex={-1} className="text-[1.5rem]">
        {daily ? 'C’est fait pour aujourd’hui.' : 'Série terminée'}
      </h2>
      <p className="mt-2 max-w-xl">{summaryMessage(score, total)}</p>

      {trialOver ? (
        <AccountWall
          reason="trial"
          trialQuestions={access.trial!.questions}
          freeQuestionsPerTopic={access.freeQuestionsPerTopic}
          freeExams={access.freeExams}
          className="mt-5 border-sapin-100 bg-sapin-50 shadow-none"
        />
      ) : (
        <div className="mt-5 flex flex-wrap gap-3">
          {next}
          <Link href="/entrainement" className={buttonClasses('secondary', 'w-full sm:w-auto')}>
            {daily ? 'Arrêter là' : 'Arrêter pour aujourd’hui'}
          </Link>
        </div>
      )}

      {daily && week && (
        <div className="mt-6 rounded-carte bg-papier p-4">
          <h3 className="font-texte text-[1.0625rem] font-bold tracking-normal">Ma semaine</h3>
          <div className="mt-3">
            <WeekDots week={week} withGoal={false} />
          </div>
        </div>
      )}

      <h3 className="mt-8 font-texte text-[1.0625rem] font-bold tracking-normal">Ce que vous avez vu aujourd’hui</h3>
      <p className="mt-1 text-petit text-encre-doux">Touchez une question pour relire sa correction.</p>
      <ol ref={listRef} className="mt-3 grid gap-2">
        {items.map((item) => (
          <li key={item.position}>
            <button
              type="button"
              data-position={item.position}
              onClick={() => onView(item.position)}
              className="flex min-h-12 w-full items-start gap-3 rounded-xl border border-ligne bg-white px-3.5 py-2.5 text-left transition-colors hover:border-sapin-500"
            >
              {item.correct ? (
                <span aria-hidden="true" className="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-sapin-500 text-white">
                  <CheckIcon className="size-3.5" />
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="mt-0.5 grid size-6 flex-none place-items-center rounded-full border-2 border-ocre-500 bg-ocre-100 font-bold leading-none text-ocre-700"
                >
                  ↻
                </span>
              )}
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="sr-only">{item.correct ? 'Réussie' : 'À revoir'} : </span>
                <span className="line-clamp-2 text-petit text-encre-doux">{item.question.statement}</span>
                <strong className="text-[1.0625rem] leading-snug">{item.correctText}</strong>
              </span>
            </button>
          </li>
        ))}
      </ol>

      {sheet && (
        <p className="mt-4">
          <Link href={`/fiches/${sheet.slug}`} className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4">
            Lire la fiche « {sheet.title} »
          </Link>
        </p>
      )}

      {showOffer && <LockedNotice locked={access.locked} primary={false} countdown={countdown} />}
      <p className="mt-6 text-petit text-encre-doux">C’est un entraînement : seul l’examen officiel donne l’attestation.</p>
    </div>
  );
}
