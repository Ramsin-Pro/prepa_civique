import type { Request } from 'express';
import { prisma } from '../db.js';
import { HttpError, accountRequired } from '../http/errors.js';
import { learnerKey } from '../http/learner.js';
import { accessOf, isFreeQuestion } from '../premium/access.js';
import { examInProgress, inOpenExam } from './exam-attempts.js';
import { visibleWhere } from './visibility.js';

// Révision à l'écoute (R8 de l'audit UX) : la bonne réponse est donnée sans que la personne ait répondu.
// Elle ne voit ainsi rien de plus qu'à l'entraînement : les mêmes droits que l'affichage de la question,
// jamais pendant un examen blanc en cours (§5), et aucune réponse enregistrée dans la répétition espacée.
// Réservée aux comptes : sans compte, l'essai se fait en répondant aux questions.

/**
 * Autorise la révélation de la bonne réponse d'une question, pour un compte connecté : offre Premium, question ouverte
 * gratuitement sur l'un de ses parcours (`pathIds`), ou question d'un examen blanc terminé. Refusée sans compte, et
 * pendant un examen blanc en cours qui contient la question, quels que soient les droits.
 */
export async function assertCanReveal(req: Request, questionId: number, pathIds: readonly number[]) {
  if (!req.auth) throw accountRequired('La révision à l’écoute demande un compte gratuit. Créez votre compte pour l’utiliser.');
  const learner = learnerKey(req);
  if (learner) {
    const [inRunningExam, inEndedExam] = await Promise.all([
      inOpenExam(learner, questionId),
      prisma.examAttemptQuestion.count({ where: { questionId, attempt: { learnerKey: learner, endedAt: { not: null } } } }),
    ]);
    if (inRunningExam) throw examInProgress();
    if (inEndedExam > 0) return;
  }
  if ((await accessOf(req)).premium) return;
  if (await isFreeQuestion(learner, questionId, pathIds, visibleWhere)) return;
  throw new HttpError(403, 'premium_required', 'Cette question fait partie de l’offre Premium.');
}
