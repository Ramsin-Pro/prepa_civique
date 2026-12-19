import { track } from '../audit.js';
import { prisma } from '../db.js';
import type { ExamMode, ExamTiming, Prisma } from '../generated/prisma/client.js';
import { HttpError } from '../http/errors.js';
import { attemptItemsAsShown } from './attempt-content.js';
import { ANSWER_GRACE_MS, correctAnswerOf, scoreExam } from './logic.js';
import { recordAnswers } from './progress.js';

// Règles communes des tentatives d'examen blanc (E10, E11, décision n° 34) : durée accordée selon le mode, examen
// « en cours » (dont les questions ne sont corrigées nulle part ailleurs), correction finale calculée une seule fois.

/** Temps majoré d'un tiers, comme l'aménagement que certains candidats peuvent obtenir : 45 minutes deviennent 1 heure. */
const EXTENDED_TIME_FACTOR = 4 / 3;

/**
 * Examen personnalisé sans limite de temps : pas de chronomètre, mais une fin quand même, très au-delà d'une séance.
 * Tant qu'un examen est en cours, l'entraînement refuse de corriger ses questions : un examen sans fin les bloquerait
 * pour toujours. Passé ce délai, l'examen est corrigé comme un examen dont le temps est écoulé (finishExpiredAttempts).
 */
export const UNTIMED_EXAM_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Durée accordée en secondes, ou null sans limite de temps. */
export function grantedSeconds(timing: ExamTiming, templateSeconds: number): number | null {
  if (timing === 'UNTIMED') return null;
  return timing === 'EXTENDED' ? Math.round(templateSeconds * EXTENDED_TIME_FACTOR) : templateSeconds;
}

/** Fin du temps, calculée par le serveur au départ de l'examen. */
export function expiryFor(startedAt: Date, timing: ExamTiming, templateSeconds: number): Date {
  const seconds = grantedSeconds(timing, templateSeconds);
  return new Date(startedAt.getTime() + (seconds === null ? UNTIMED_EXAM_DAYS * DAY_MS : seconds * 1000));
}

/** Le mode et le temps tels que l'API les donne : en minuscules, comme les autres valeurs publiques. */
export const publicMode = (mode: ExamMode) => (mode === 'CUSTOM' ? ('custom' as const) : ('real' as const));
export const publicTiming = (timing: ExamTiming) => timing.toLowerCase() as 'standard' | 'extended' | 'untimed';

/** Le seuil n'a de sens que dans les conditions de l'examen : null pour un examen personnalisé. */
export const thresholdOf = (mode: ExamMode, score: number | null, passThreshold: number) =>
  mode === 'REAL' ? (score ?? 0) >= passThreshold : null;

/**
 * Tentatives encore ouvertes aux réponses : non terminées, et dont la fin, marge de latence comprise (ANSWER_GRACE_MS),
 * n'est pas passée. Ce sont celles dont aucune correction ne doit sortir : pendant la marge, une réponse est encore
 * acceptée, l'entraînement ne doit donc pas pouvoir la donner.
 */
export const openAttemptWhere = (learnerKey: string, now = new Date()) =>
  ({ learnerKey, endedAt: null, expiresAt: { gt: new Date(now.getTime() - ANSWER_GRACE_MS) } }) satisfies Prisma.ExamAttemptWhereInput;

/** La question fait-elle partie d'un examen blanc encore ouvert de l'apprenant ? */
export async function inOpenExam(learnerKey: string, questionId: number): Promise<boolean> {
  return (await prisma.examAttemptQuestion.count({ where: { questionId, attempt: openAttemptWhere(learnerKey) } })) > 0;
}

export const examInProgress = () =>
  new HttpError(409, 'exam_in_progress', "Cette question fait partie de votre examen blanc en cours. Sa correction sera visible à la fin de l'examen.");

/**
 * Corrige et termine une tentative, une seule fois. La tentative est d'abord verrouillée puis marquée terminée (verrou
 * gardé jusqu'à la fin de la transaction) : une réponse envoyée au même moment attend, puis est refusée (exam_finished), et
 * le score porte exactement sur les réponses enregistrées. Correction avec le contenu du début de la tentative, même
 * si une question a été retouchée depuis. Renvoie false si la tentative était déjà terminée (ou n'existe pas).
 * `endedAt` : maintenant (par défaut), ou la fin du temps pour une tentative abandonnée et corrigée après coup.
 */
export async function finishAttempt(attemptId: string, learnerKey: string, endedAt?: Date): Promise<boolean> {
  const answered = await prisma.$transaction(async (tx) => {
    // Verrou d'abord : les réponses en cours d'enregistrement passent avant, et l'heure de fin est prise après elles.
    const [locked] = await tx.$queryRaw<{ ended_at: Date | null }[]>`
      SELECT ended_at FROM exam_attempts WHERE id = ${attemptId}::uuid AND visitor_hash = ${learnerKey} FOR UPDATE`;
    if (!locked || locked.ended_at) return null;
    await tx.examAttempt.update({ where: { id: attemptId }, data: { endedAt: endedAt ?? new Date() } });

    const attempt = await tx.examAttempt.findUniqueOrThrow({
      where: { id: attemptId },
      select: {
        startedAt: true,
        template: { select: { passThreshold: true } },
        items: {
          select: {
            id: true,
            answerId: true,
            answerOrder: true,
            question: {
              select: {
                id: true,
                statement: true,
                explanation: true,
                status: true,
                topic: { select: { slug: true, title: true } },
                answers: { select: { id: true, text: true, isCorrect: true, position: true } },
              },
            },
          },
        },
      },
    });
    const graded = (await attemptItemsAsShown(attempt.startedAt, attempt.items)).map((item) => ({
      itemId: item.id,
      questionId: item.question.id,
      topic: item.question.topic,
      chosenAnswerId: item.answerId,
      correctAnswerId: correctAnswerOf(item.shown.answers),
    }));
    const isRight = (item: (typeof graded)[number]) => item.chosenAnswerId !== null && item.chosenAnswerId === item.correctAnswerId;
    const { score } = scoreExam(graded, attempt.template.passThreshold);

    await tx.examAttemptQuestion.updateMany({ where: { id: { in: graded.filter(isRight).map((item) => item.itemId) } }, data: { isCorrect: true } });
    await tx.examAttemptQuestion.updateMany({
      where: { id: { in: graded.filter((item) => !isRight(item)).map((item) => item.itemId) } },
      data: { isCorrect: false },
    });
    await tx.examAttempt.update({ where: { id: attemptId }, data: { score } });
    return graded.filter((item) => item.chosenAnswerId !== null).map((item) => ({ questionId: item.questionId, correct: isRight(item) }));
  });
  if (answered === null) return false;

  // Les réponses données nourrissent la répétition espacée : une erreur revient en révision.
  // Une question laissée sans réponse (examen interrompu…) reste « à découvrir » au lieu de remplir les révisions.
  await recordAnswers(learnerKey, answered);
  await track('exam_finish', { learnerKey });
  return true;
}

/**
 * Tentatives abandonnées dont le temps est écoulé (onglet fermé avant la fin, examen sans limite jamais terminé) :
 * corrigées avec les réponses enregistrées, datées de la fin du temps. Sans cela, elles ne seraient ni à reprendre ni
 * dans l'historique, et l'examen gratuit serait utilisé sans résultat. Les traces sans questions gardées pour un
 * visiteur après la connexion (mergeVisitorProgress) ne sont jamais corrigées.
 */
export async function finishExpiredAttempts(learnerKey: string, now = new Date()) {
  const expired = await prisma.examAttempt.findMany({
    where: { learnerKey, endedAt: null, expiresAt: { lte: new Date(now.getTime() - ANSWER_GRACE_MS) }, items: { some: {} } },
    select: { id: true, expiresAt: true },
    take: 20,
  });
  for (const attempt of expired) await finishAttempt(attempt.id, learnerKey, attempt.expiresAt);
}
