import { plural } from './labels';
import { planMonths } from './plans';
import type { Plan } from './types';

// Date d'examen saisie dans « Mon suivi » (Me.examDate), rappelée près de l'offre Premium (audit du 21/11/2026, P2-4).
// Seulement des faits : les jours restants, la durée réelle des pass, les questions pas encore vues. Aucune prédiction
// de réussite, et jamais de pression : l'examen lointain dit qu'il n'y a pas d'urgence.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Jour du calendrier en France (minuit UTC du jour à Paris) : le même sur le serveur et dans le navigateur. */
function parisDay(date: Date): number {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date)
    .split('-')
    .map(Number);
  return Date.UTC(year!, month! - 1, day!);
}

/** Jours avant l'examen, ou null si la date est absente, illisible, passée ou aujourd'hui : rien n'est alors affiché. */
export function daysUntilExam(examDate: string | null | undefined, now = new Date()): number | null {
  const match = examDate ? /^(\d{4})-(\d{2})-(\d{2})/.exec(examDate) : null;
  if (!match) return null;
  const exam = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const days = Math.round((exam - parisDay(now)) / DAY_MS);
  return days > 0 ? days : null;
}

/** « Votre examen est dans 21 jours », « Votre examen est demain ». */
export const examLead = (days: number) => `Votre examen est ${days === 1 ? 'demain' : `dans ${days} jours`}`;

/** Le pass le plus court qui dure jusqu'au jour de l'examen, ou null si l'examen est plus loin que le pass le plus long. */
export function passForExam<T extends Pick<Plan, 'durationDays'>>(plans: readonly T[], days: number): T | null {
  return [...plans].sort((a, b) => a.durationDays - b.durationDays).find((plan) => plan.durationDays >= days) ?? null;
}

/**
 * Phrase de la page Tarifs, d'après la durée réelle des pass (durationDays) :
 * « Votre examen est dans 21 jours : le pass 1 mois suffit. »
 * « Votre examen est dans 75 jours : le pass 3 mois couvre jusqu'à votre examen. »
 */
export function examPassSentence(plans: readonly Pick<Plan, 'durationDays'>[], days: number): string | null {
  if (plans.length === 0) return null;
  const sorted = [...plans].sort((a, b) => a.durationDays - b.durationDays);
  const covering = passForExam(sorted, days);
  if (!covering) {
    return `${examLead(days)}, plus loin que la fin du pass le plus long (${planMonths(sorted.at(-1)!)}). Vous pouvez commencer avec le compte gratuit et prendre le pass plus tard.`;
  }
  return covering === sorted[0]
    ? `${examLead(days)} : le pass ${planMonths(covering)} suffit.`
    : `${examLead(days)} : le pass ${planMonths(covering)} couvre jusqu’à votre examen.`;
}

/** Phrase du bilan de série : « Votre examen est dans 21 jours. Il vous reste 171 questions à voir. » */
export function examProgressSentence(days: number, remaining: number): string {
  return remaining > 0 ? `${examLead(days)}. Il vous reste ${plural(remaining, 'question')} à voir.` : `${examLead(days)}.`;
}
