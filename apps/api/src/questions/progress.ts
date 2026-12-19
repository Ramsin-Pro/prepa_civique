import { prisma } from '../db.js';
import { nextState, type LearnerState } from './learning.js';

/**
 * Même réponse à la même question renvoyée peu après la précédente : double clic, ou nouvel envoi après une coupure
 * de connexion. Elle ne compte qu'une fois, sans faire monter la question d'une boîte de plus dans la répétition espacée.
 */
export const REPLAY_WINDOW_MS = 60_000;

/** États d'apprentissage d'un apprenant (visiteur ou compte) pour une liste de questions. */
export async function loadStates(learnerKey: string, questionIds: readonly number[]) {
  const rows = await prisma.visitorQuestionState.findMany({
    where: { learnerKey, questionId: { in: [...questionIds] } },
    select: { questionId: true, box: true, attempts: true, correctCount: true, dueAt: true, lastCorrect: true, lastAnsweredAt: true },
  });
  return new Map(rows.map((row) => [row.questionId, row]));
}

/** Une réponse identique à la dernière, donnée il y a moins de REPLAY_WINDOW_MS. */
export function isReplay(previous: Pick<LearnerState, 'lastCorrect' | 'lastAnsweredAt'> | undefined, correct: boolean, now: Date): boolean {
  if (!previous) return false;
  const elapsed = now.getTime() - previous.lastAnsweredAt.getTime();
  return previous.lastCorrect === correct && elapsed >= 0 && elapsed < REPLAY_WINDOW_MS;
}

export type RecordedAnswer = { state: LearnerState; replay: boolean };

/**
 * Enregistre des réponses (entraînement ou examen blanc) et recalcule la prochaine révision de chaque question.
 * `ignoreReplays` (entraînement) : une réponse rejouée (isReplay) n'est pas enregistrée de nouveau, l'état reste le même.
 * Deux envois simultanés de la même réponse partent du même état et écrivent le même résultat.
 */
export async function recordAnswers(
  learnerKey: string,
  answers: readonly { questionId: number; correct: boolean }[],
  { now = new Date(), ignoreReplays = false }: { now?: Date; ignoreReplays?: boolean } = {},
): Promise<Map<number, RecordedAnswer>> {
  if (answers.length === 0) return new Map();
  const previous = await loadStates(learnerKey, answers.map((answer) => answer.questionId));
  const results = new Map<number, RecordedAnswer>();
  const updates: { questionId: number; state: LearnerState }[] = [];
  for (const { questionId, correct } of answers) {
    const before = previous.get(questionId);
    if (ignoreReplays && before && isReplay(before, correct, now)) {
      results.set(questionId, { state: before, replay: true });
      continue;
    }
    const state = nextState(before ?? null, correct, now);
    updates.push({ questionId, state });
    results.set(questionId, { state, replay: false });
  }

  if (updates.length > 0) {
    await prisma.$transaction(
      updates.map(({ questionId, state }) =>
        prisma.visitorQuestionState.upsert({
          where: { learnerKey_questionId: { learnerKey, questionId } },
          create: { learnerKey, questionId, ...state },
          update: state,
        }),
      ),
    );
  }
  return results;
}
