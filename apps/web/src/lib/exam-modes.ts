import type { ExamOptions } from './types';

// Les deux modes de l'examen blanc (décision n° 34) : les mêmes mots partout, sur le choix, pendant l'épreuve,
// dans le résultat et dans l'historique.

export const REAL_MODE_LABEL = 'Comme le jour de l’examen';
export const CUSTOM_MODE_LABEL = 'Examen personnalisé';
/** Rappel affiché pendant un examen personnalisé et en tête de son résultat. */
export const CUSTOM_MODE_NOTICE = 'Examen personnalisé : ce ne sont pas les conditions de l’examen.';

/** Durée lisible : « 45 minutes », « 1 heure », « 1 heure et 20 minutes ». */
export function durationLabel(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hoursText = `${hours} heure${hours > 1 ? 's' : ''}`;
  return rest === 0 ? hoursText : `${hoursText} et ${rest} minute${rest > 1 ? 's' : ''}`;
}

/** Réglages d'un examen personnalisé, en quelques mots : « 1 heure · lecture à voix haute · texte plus grand ». */
export function optionsSummary(options: ExamOptions, durationSeconds: number | null): string {
  return [
    options.timing === 'untimed' || durationSeconds === null ? 'sans limite de temps' : durationLabel(durationSeconds),
    options.readAloud && 'lecture à voix haute',
    options.largeText && 'texte plus grand',
  ]
    .filter(Boolean)
    .join(' · ');
}
