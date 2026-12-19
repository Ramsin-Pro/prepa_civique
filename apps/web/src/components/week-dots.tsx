'use client';

import { useEffect, useState } from 'react';

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAY_NAMES = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const GOAL_KEY = 'repere:objectif-semaine';
const GOALS = [2, 3, 5] as const;

type Week = { days: boolean[]; today: number; answers: number };

function readGoal(): number | null {
  try {
    const value = Number(localStorage.getItem(GOAL_KEY));
    return GOALS.includes(value as (typeof GOALS)[number]) ? value : null;
  } catch {
    return null;
  }
}

/**
 * « Ma semaine » (audit du 21/11/2026, R9) : sept ronds du lundi au dimanche, pleins les jours où la personne a
 * répondu. Une régularité sans culpabilité : jamais de série de jours d'affilée, jamais de record, et le lundi tout
 * repart vide. L'objectif de jours par semaine est facultatif et reste sur l'appareil.
 */
export function WeekDots({ week, withGoal = true, tone = 'light' }: { week: Week; withGoal?: boolean; tone?: 'light' | 'dark' }) {
  const [goal, setGoal] = useState<number | null>(null);
  const [choosing, setChoosing] = useState(false);
  useEffect(() => setGoal(readGoal()), []);

  const activeDays = week.days.filter(Boolean).length;
  const choose = (value: number | null) => {
    setGoal(value);
    setChoosing(false);
    try {
      if (value === null) localStorage.removeItem(GOAL_KEY);
      else localStorage.setItem(GOAL_KEY, String(value));
    } catch {
      // Stockage indisponible : l'objectif vaut pour cette visite seulement.
    }
  };

  const muted = tone === 'dark' ? 'text-white/85' : 'text-encre-doux';
  const summary =
    activeDays === 0
      ? week.today === 0
        ? 'Nouvelle semaine.'
        : 'Pas encore de révision cette semaine. Quelques minutes suffisent.'
      : goal
        ? `${Math.min(activeDays, goal)} jour${activeDays > 1 ? 's' : ''} sur ${goal} cette semaine, ${week.answers} question${week.answers > 1 ? 's' : ''}.`
        : `Cette semaine : ${activeDays} jour${activeDays > 1 ? 's' : ''}, ${week.answers} question${week.answers > 1 ? 's' : ''}.`;

  return (
    <div>
      <ol aria-label="Les jours de cette semaine" className="flex gap-1.5 sm:gap-2">
        {DAY_LETTERS.map((letter, index) => {
          const done = week.days[index] ?? false;
          const isToday = index === week.today;
          return (
            <li key={DAY_NAMES[index]} className="flex flex-col items-center gap-1">
              <span
                aria-hidden="true"
                className={`grid size-9 place-items-center rounded-full border-2 text-petit font-bold ${
                  done
                    ? 'border-sapin-500 bg-sapin-500 text-white'
                    : tone === 'dark'
                      ? 'border-white/40 text-white/85'
                      : 'border-ligne bg-white text-encre-doux'
                } ${isToday ? 'ring-2 ring-ocre-500 ring-offset-2' : ''}`}
              >
                {done ? '✓' : letter}
              </span>
              <span className="sr-only">
                {DAY_NAMES[index]} : {done ? 'révision faite' : index > week.today ? 'à venir' : 'pas de révision'}
                {isToday ? ' (aujourd’hui)' : ''}
              </span>
            </li>
          );
        })}
      </ol>
      <p className={`mt-2 text-petit ${muted}`}>{summary}</p>
      {withGoal &&
        (choosing ? (
          <fieldset className="mt-2">
            <legend className={`text-petit font-bold ${tone === 'dark' ? 'text-white' : ''}`}>Combien de jours par semaine voulez-vous réviser ?</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {GOALS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => choose(value)}
                  aria-pressed={goal === value}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 border-ligne bg-white px-4 font-bold text-encre hover:border-sapin-500 aria-pressed:border-sapin-700 aria-pressed:bg-sapin-50"
                >
                  {value}
                </button>
              ))}
              <button
                type="button"
                onClick={() => choose(null)}
                className="inline-flex min-h-11 items-center rounded-full border-2 border-ligne bg-white px-4 font-bold text-encre hover:border-sapin-500"
              >
                Je ne sais pas
              </button>
            </div>
          </fieldset>
        ) : (
          <button
            type="button"
            onClick={() => setChoosing(true)}
            className={`mt-1 inline-flex min-h-11 items-center text-petit font-bold underline underline-offset-4 ${tone === 'dark' ? 'text-white' : 'text-sapin-700'}`}
          >
            {goal ? 'Changer mon objectif' : 'Choisir un objectif (facultatif)'}
          </button>
        ))}
    </div>
  );
}
