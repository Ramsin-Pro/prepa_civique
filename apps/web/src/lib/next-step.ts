import { plural } from './labels';
import type { Progress } from './types';

export type NextStep = { text: string; label: string; href: string; duration: string };

const minutes = (questions: number) => `environ ${Math.max(1, Math.round(questions / 2))} minutes`;

/**
 * Prochaine étape conseillée, la même partout (tableau de bord, entraînement, progression) :
 * commencer, revoir ce qui est dû, continuer le thème le moins acquis, ou passer un examen blanc.
 */
export function nextStep(progress: Progress | null, fallbackHref = '/entrainement'): NextStep {
  if (!progress || progress.totals.seen === 0) {
    const first = progress?.topics[0];
    return {
      text: first
        ? `Commencez par le premier thème, « ${first.title} » : chaque réponse est corrigée et expliquée.`
        : 'Commencez par un thème : chaque réponse est corrigée et expliquée.',
      label: 'Commencer : 10 questions',
      href: first && progress ? `/entrainement/${progress.path.slug}/${first.slug}` : fallbackHref,
      duration: minutes(10),
    };
  }
  const { recommendation, path } = progress;
  if (recommendation.kind === 'review') {
    return {
      text: `${plural(recommendation.count, 'question')} à revoir : c’est le meilleur moment pour les retenir.`,
      label: recommendation.count > 1 ? `Revoir mes ${recommendation.count} questions` : 'Revoir ma question',
      href: `/entrainement/${path.slug}/revisions`,
      duration: minutes(Math.min(recommendation.count, 10)),
    };
  }
  if (recommendation.kind === 'topic') {
    return {
      text: `Continuez avec le thème « ${recommendation.title} », le moins acquis pour l’instant.`,
      label: 'Continuer ce thème',
      href: `/entrainement/${path.slug}/${recommendation.slug}`,
      duration: minutes(10),
    };
  }
  return {
    text: 'Tout est acquis : passez un examen blanc pour vous mettre en conditions réelles.',
    label: 'Passer un examen blanc',
    href: `/examen-blanc?parcours=${path.slug}`,
    duration: '45 minutes au plus',
  };
}
