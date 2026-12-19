import type { Request, Response } from 'express';
import { prisma } from '../db.js';
import { keepTrialUsage } from '../premium/access.js';
import { ensureVisitor, visitorHash } from './visitor.js';

// L'apprenant est la personne dont on suit la progression : le compte s'il est connecté,
// sinon le visiteur anonyme (cookie). À la connexion, la progression anonyme rejoint le compte.

export const userLearnerKey = (userId: string) => `user:${userId}`;

export function learnerKey(req: Request): string | null {
  return req.auth ? userLearnerKey(req.auth.userId) : visitorHash(req);
}

export function ensureLearner(req: Request, res: Response): string {
  return req.auth ? userLearnerKey(req.auth.userId) : ensureVisitor(req, res);
}

/**
 * À la connexion et à l'inscription : la progression de l'essai rejoint le compte, puis le cookie « essai » la compte
 * encore après la déconnexion. Un échec est journalisé sans empêcher la connexion : la progression reste celle du
 * visiteur (toujours comptée dans son essai) et rejoindra le compte à la connexion suivante.
 */
export async function attachTrialToAccount(req: Request, res: Response, userId: string) {
  try {
    keepTrialUsage(req, res, await mergeVisitorProgress(req, userId));
  } catch (error) {
    req.log.error({ err: error }, 'Rattachement de la progression d’essai impossible');
  }
}

/**
 * Rattache au compte la progression du visiteur anonyme : révisions, favoris (questions et fiches) et examens blancs.
 * Pour une question suivie des deux côtés, l'état le plus récent l'emporte et les compteurs s'additionnent.
 * Le visiteur garde une trace de ses examens blancs : son examen gratuit reste utilisé après la déconnexion.
 * Renvoie le nombre de questions travaillées par le visiteur qui ont rejoint le compte (0 sans cookie visiteur).
 */
export async function mergeVisitorProgress(req: Request, userId: string): Promise<number> {
  const visitor = visitorHash(req);
  if (!visitor) return 0;
  const target = userLearnerKey(userId);

  return prisma.$transaction(async (tx) => {
    const [fromVisitor, fromUser] = await Promise.all([
      tx.visitorQuestionState.findMany({ where: { learnerKey: visitor } }),
      tx.visitorQuestionState.findMany({ where: { learnerKey: target } }),
    ]);
    const userStates = new Map(fromUser.map((state) => [state.questionId, state]));

    for (const state of fromVisitor) {
      const existing = userStates.get(state.questionId);
      if (!existing) continue;
      const latest = state.lastAnsweredAt > existing.lastAnsweredAt ? state : existing;
      await tx.visitorQuestionState.update({
        where: { learnerKey_questionId: { learnerKey: target, questionId: state.questionId } },
        data: {
          box: latest.box,
          dueAt: latest.dueAt,
          lastCorrect: latest.lastCorrect,
          lastAnsweredAt: latest.lastAnsweredAt,
          attempts: existing.attempts + state.attempts,
          correctCount: existing.correctCount + state.correctCount,
        },
      });
    }
    await tx.visitorQuestionState.deleteMany({ where: { learnerKey: visitor, questionId: { in: [...userStates.keys()] } } });
    await tx.visitorQuestionState.updateMany({ where: { learnerKey: visitor }, data: { learnerKey: target } });

    const favorites = await tx.visitorFavorite.findMany({ where: { learnerKey: visitor }, select: { questionId: true } });
    if (favorites.length > 0) {
      await tx.visitorFavorite.createMany({
        data: favorites.map(({ questionId }) => ({ learnerKey: target, questionId })),
        skipDuplicates: true,
      });
      await tx.visitorFavorite.deleteMany({ where: { learnerKey: visitor } });
    }

    const sheetFavorites = await tx.sheetFavorite.findMany({ where: { learnerKey: visitor }, select: { sheetId: true } });
    if (sheetFavorites.length > 0) {
      await tx.sheetFavorite.createMany({
        data: sheetFavorites.map(({ sheetId }) => ({ learnerKey: target, sheetId })),
        skipDuplicates: true,
      });
      await tx.sheetFavorite.deleteMany({ where: { learnerKey: visitor } });
    }

    // Les examens passent au compte avec leur identifiant (la page de résultat reste valable). Pour chacun, le visiteur
    // garde une trace sans questions ni réponses, déjà expirée et jamais terminée : invisible dans ses listes, elle
    // compte seulement dans ses examens commencés. Sans elle, se déconnecter rendrait l'examen gratuit, à refaire
    // autant de fois que l'on se connecte. Les traces ne sont jamais rattachées à un compte.
    // Une seule requête déplace et renvoie les examens : deux connexions simultanées du même navigateur ne laissent
    // pas deux traces par examen (l'examen gratuit compterait double).
    const moved = await tx.examAttempt.updateManyAndReturn({
      where: { learnerKey: visitor, items: { some: {} } },
      data: { learnerKey: target },
      select: { templateId: true, startedAt: true },
    });
    if (moved.length > 0) {
      await tx.examAttempt.createMany({
        data: moved.map(({ templateId, startedAt }) => ({ templateId, learnerKey: visitor, startedAt, expiresAt: startedAt })),
      });
    }
    return fromVisitor.length;
  });
}
