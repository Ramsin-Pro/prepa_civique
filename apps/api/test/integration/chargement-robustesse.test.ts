import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/db.js';
import type { ContentQuestion } from '../../src/seed/content.js';
import type { SheetDraft } from '../../src/seed/editorial.js';
import { importQuestion, importSheet } from '../../src/seed/import.js';
import { createTestPath, deleteTestPath } from './helpers.js';

// Chargement des contenus (audit du 21/11/2026) : une question retouchée dans le back-office reste protégée même quand
// le compte de son éditeur a été supprimé, et compléter les champs vides d'un contenu validé est idempotent et tracé.

let fixture: Awaited<ReturnType<typeof createTestPath>>;
const touched: { entity: string; id: number }[] = [];

function questionFromFile(reference: string): ContentQuestion {
  return {
    reference,
    type: 'ORIGINAL_KNOWLEDGE',
    notion: null,
    scenePlace: null,
    statement: 'Énoncé tel qu’il est écrit dans le fichier ?',
    answers: ['Bonne réponse du fichier', 'Autre réponse 1', 'Autre réponse 2', 'Autre réponse 3'],
    explanation: 'Explication du fichier, assez longue pour être valide.',
    answerSource: null,
    difficulty: 1,
    confidence: 'high',
    reviewNote: null,
    topic: fixture.topic.slug,
  };
}

function sheetFromFile(slug: string): SheetDraft {
  return {
    slug,
    notion: null,
    title: 'Fiche du fichier',
    summary: 'Résumé de la fiche, tel qu’il est écrit dans le fichier.',
    essentials: ['Première phrase du fichier, assez longue.', 'Deuxième phrase du fichier, assez longue.', 'Troisième phrase du fichier, assez longue.'],
    memoryTip: 'Repère du fichier, assez long pour être valide.',
    keyPoints: ['Premier point du fichier', 'Deuxième point du fichier'],
    examples: [],
    vocabulary: [],
    sources: [{ label: 'Source de test', url: 'https://www.service-public.gouv.fr' }],
    confidence: 'high',
    reviewNote: null,
    topic: fixture.topic.slug,
    position: 1,
  };
}

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 1, situations: 0 });
});

afterAll(async () => {
  for (const { entity, id } of touched) await prisma.auditLog.deleteMany({ where: { entity, entityId: String(id) } });
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('question retouchée dans le back-office', () => {
  it('reste protégée quand le compte de son éditeur a été supprimé (l’historique des versions le dit)', async () => {
    const reference = `TST-${fixture.suffix.slice(0, 4).toUpperCase()}-101`;
    const context = { pathId: fixture.path.id, topicId: fixture.topic.id, officialSourceId: null, answerSourceId: null };
    const { id } = await importQuestion(questionFromFile(reference), context);
    // Retouche du back-office (version gardée), puis suppression du compte : lastEditedById repasse à vide.
    await prisma.questionVersion.create({ data: { questionId: id, version: 1, snapshot: {}, editorId: null } });
    await prisma.question.update({ where: { id }, data: { statement: 'Énoncé retouché par l’équipe ?', version: 2, lastEditedById: null } });

    expect((await importQuestion(questionFromFile(reference), context)).outcome).toBe('protected');
    expect((await prisma.question.findUniqueOrThrow({ where: { id } })).statement).toBe('Énoncé retouché par l’équipe ?');
  });
});

describe('compléter une fiche validée', () => {
  it('écrit les champs vides une seule fois, le note au journal, puis ne change plus rien', async () => {
    const slug = `complement-robuste-${fixture.suffix}`;
    await importSheet({ ...sheetFromFile(slug), essentials: [], memoryTip: null }, fixture.topic.id);
    const sheet = await prisma.revisionSheet.update({ where: { slug }, data: { status: 'PUBLISHED' } });
    touched.push({ entity: 'sheet', id: sheet.id });

    expect(await importSheet(sheetFromFile(slug), fixture.topic.id)).toBe('completed');
    expect(await prisma.auditLog.count({ where: { entity: 'sheet', entityId: String(sheet.id), action: 'sheet.complete' } })).toBe(1);
    const after = await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } });
    expect(after.status).toBe('PUBLISHED');

    // Relancé : plus rien à compléter, rien n'est réécrit ni journalisé de nouveau.
    expect(await importSheet({ ...sheetFromFile(slug), memoryTip: 'Un autre repère du fichier, assez long.' }, fixture.topic.id)).toBe('protected');
    expect((await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).memoryTip).toBe(after.memoryTip);
    expect(await prisma.auditLog.count({ where: { entity: 'sheet', entityId: String(sheet.id), action: 'sheet.complete' } })).toBe(1);
  });

  it('ne remplace pas un champ rempli entre la lecture et l’écriture', async () => {
    const slug = `complement-course-${fixture.suffix}`;
    await importSheet({ ...sheetFromFile(slug), essentials: [], memoryTip: null }, fixture.topic.id);
    const sheet = await prisma.revisionSheet.update({ where: { slug }, data: { status: 'PUBLISHED' } });
    touched.push({ entity: 'sheet', id: sheet.id });

    // Le repère est saisi dans le back-office pendant que le chargement lit la fiche : on simule l'ordre des écritures
    // en interceptant la première lecture du chargement.
    const original = prisma.revisionSheet.findUnique.bind(prisma.revisionSheet);
    let intercepted = false;
    (prisma.revisionSheet as { findUnique: unknown }).findUnique = async (args: Parameters<typeof original>[0]) => {
      const row = await original(args);
      if (!intercepted) {
        intercepted = true;
        await prisma.revisionSheet.update({ where: { slug }, data: { memoryTip: 'Repère saisi par l’équipe.' } });
      }
      return row;
    };
    try {
      expect(await importSheet(sheetFromFile(slug), fixture.topic.id)).toBe('completed');
    } finally {
      (prisma.revisionSheet as { findUnique: unknown }).findUnique = original;
    }
    const after = await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } });
    expect(after.memoryTip).toBe('Repère saisi par l’équipe.');
    expect(after.essentials).toHaveLength(3);
  });
});
