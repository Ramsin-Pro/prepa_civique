import { Router } from 'express';
import { prisma } from '../db.js';
import type { QuestionType } from '../generated/prisma/client.js';
import { notFound } from '../http/errors.js';
import { visibleWhere } from '../questions/visibility.js';

export const pathsRouter = Router();

const pathSelect = {
  id: true,
  code: true,
  slug: true,
  title: true,
  description: true,
  active: true,
  sources: true,
  verifiedAt: true,
} as const;

/** Thématiques avec le nombre de questions visibles pour le parcours donné. */
async function topicsWithCounts(pathId: number) {
  const topics = await prisma.topic.findMany({
    orderBy: { position: 'asc' },
    select: {
      slug: true,
      title: true,
      _count: { select: { questions: { where: { ...visibleWhere, paths: { some: { pathId } } } } } },
    },
  });
  return topics.map(({ _count, ...topic }) => ({ ...topic, questionCount: _count.questions }));
}

/**
 * Nombre de questions visibles du parcours, par type (audit du 21/11/2026, P1-6) : le site explique d'où vient le total,
 * par exemple « 191 énoncés de la liste officielle et 30 mises en situation rédigées par Repère ». Les statuts sont ceux
 * des thèmes (visibleWhere) : en production, les questions publiées seulement, et la somme est toujours le total affiché.
 */
async function questionsByType(pathId: number): Promise<Record<QuestionType, number>> {
  const groups = await prisma.question.groupBy({
    by: ['type'],
    where: { ...visibleWhere, paths: { some: { pathId } } },
    _count: { _all: true },
  });
  const counts: Record<QuestionType, number> = { OFFICIAL_KNOWLEDGE: 0, ORIGINAL_KNOWLEDGE: 0, ORIGINAL_SITUATION: 0 };
  for (const group of groups) counts[group.type] = group._count._all;
  return counts;
}

type PathRow = { id: number; code: string; slug: string; title: string; description: string; active: boolean; sources: unknown; verifiedAt: Date | null };

async function present({ id, ...path }: PathRow) {
  const [topics, byType] = await Promise.all([topicsWithCounts(id), questionsByType(id)]);
  return { ...path, topics, questionsByType: byType };
}

pathsRouter.get('/', async (_req, res) => {
  const paths = await prisma.path.findMany({ orderBy: { position: 'asc' }, select: pathSelect });
  res.json(await Promise.all(paths.map(present)));
});

pathsRouter.get('/:slug', async (req, res) => {
  const path = await prisma.path.findUnique({ where: { slug: req.params.slug }, select: pathSelect });
  if (!path) throw notFound('Parcours introuvable.');
  res.json(await present(path));
});
