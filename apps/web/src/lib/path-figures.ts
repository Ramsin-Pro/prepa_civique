import { plural } from './labels';
import { site } from './site';
import type { PathSummary } from './types';

// D'où vient le nombre de questions d'un parcours (audit du 21/11/2026, P1-6). Les chiffres viennent de l'API
// (GET /api/paths, champ questionsByType) : rien n'est écrit en dur.

/** Total des questions du parcours : la somme de ses thèmes, le chiffre affiché partout sur le site. */
export const totalQuestions = (path: Pick<PathSummary, 'topics'>) => path.topics.reduce((sum, topic) => sum + topic.questionCount, 0);

/** « A », « A et B », « A, B et C ». */
function joinFrench(parts: string[]): string {
  return parts.length <= 1 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} et ${parts.at(-1)}`;
}

/**
 * « 221 questions, soit les 191 énoncés de la liste officielle et 30 mises en situation rédigées par Repère ».
 * Rien (null) sans répartition par type (API plus ancienne), sans question, ou si la répartition ne tombe pas juste.
 */
export function questionBreakdown(path: Pick<PathSummary, 'topics' | 'questionsByType'>): string | null {
  const counts = path.questionsByType;
  const total = totalQuestions(path);
  if (!counts || total === 0) return null;
  const { OFFICIAL_KNOWLEDGE: official, ORIGINAL_KNOWLEDGE: knowledge, ORIGINAL_SITUATION: situations } = counts;
  if (official + knowledge + situations !== total) return null;
  const parts = [
    official > 1 ? `les ${official} énoncés de la liste officielle` : official === 1 ? '1 énoncé de la liste officielle' : null,
    knowledge > 0 ? `${plural(knowledge, 'question de connaissance rédigée', 'questions de connaissance rédigées')} par ${site.name}` : null,
    situations > 0 ? `${plural(situations, 'mise en situation rédigée', 'mises en situation rédigées')} par ${site.name}` : null,
  ].filter((part): part is string => part !== null);
  return `${plural(total, 'question')}, soit ${joinFrench(parts)}`;
}
