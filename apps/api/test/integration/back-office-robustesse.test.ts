import { randomUUID } from 'node:crypto';
import type request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db.js';
import { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } from './helpers.js';

// Back-office (audit du 21/11/2026) : liens « javascript: » refusés, question mal formée jamais publiée, modifications
// simultanées refusées au lieu d'être écrasées, import relancé, doublons du lexique, statistiques agrégées.

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];
const glossaryIds: number[] = [];
let editor: request.Agent;
let reviewer: request.Agent;

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 2, situations: 0, status: 'IN_REVIEW' });
  const [one, two] = [await createUser('EDITOR'), await createUser('EDITOR')];
  created.push(one.id, two.id);
  editor = await loginAs(app, one.email);
  reviewer = await loginAs(app, two.email);
});

afterAll(async () => {
  await prisma.glossaryTerm.deleteMany({ where: { id: { in: glossaryIds } } });
  const questionIds = (await prisma.question.findMany({ where: { topicId: fixture.topic.id }, select: { id: true } })).map((row) => String(row.id));
  const sheetIds = (await prisma.revisionSheet.findMany({ where: { topicId: fixture.topic.id }, select: { id: true } })).map((row) => String(row.id));
  await prisma.auditLog.deleteMany({ where: { OR: [{ entity: 'question', entityId: { in: questionIds } }, { entity: 'sheet', entityId: { in: sheetIds } }] } });
  await deleteUsers(created);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('liens affichés sur le site', () => {
  it('refuse une adresse « javascript: » ou « data: » dans les sources d’une fiche, d’un parcours ou de la bibliothèque', async () => {
    const sheet = await prisma.revisionSheet.create({
      data: {
        slug: `fiche-lien-${fixture.suffix}`,
        topicId: fixture.topic.id,
        title: 'Fiche de test',
        summary: 'Résumé de la fiche de test, assez long.',
        keyPoints: ['Point 1', 'Point 2'],
        examples: [],
        vocabulary: [],
        sources: [],
        status: 'DRAFT',
      },
    });
    for (const url of ['javascript:alert(document.cookie)', 'data:text/html,<script>alert(1)</script>', 'ftp://exemple.test/x']) {
      const sources = [{ label: 'Source piégée', url }];
      expect((await editor.patch(`/api/admin/sheets/${sheet.id}`).send({ sources })).status).toBe(400);
      expect((await editor.patch(`/api/admin/paths/${fixture.path.id}`).send({ sources })).status).toBe(400);
      expect((await editor.post('/api/admin/sources').send({ label: 'Source piégée', url })).status).toBe(400);
    }
    expect((await editor.patch(`/api/admin/sheets/${sheet.id}`).send({ sources: [{ label: 'Service public', url: 'https://www.service-public.gouv.fr' }] })).status).toBe(200);
  });

  it('refuse une source « javascript: » dans un fichier importé', async () => {
    const res = await editor.post('/api/admin/questions/import').send({
      topic: fixture.topic.slug,
      pathSlugs: [fixture.path.slug],
      questions: [
        {
          reference: 'IMP-XS-001',
          type: 'ORIGINAL_KNOWLEDGE',
          statement: 'Énoncé importé de test ?',
          answers: ['Bonne réponse', 'Autre 1', 'Autre 2', 'Autre 3'],
          explanation: 'Explication importée, assez longue pour être valide.',
          answerSource: { label: 'Source piégée', url: 'javascript:alert(1)' },
          confidence: 'high',
        },
      ],
    });
    expect(res.status).toBe(201);
    expect(res.body.imported).toBe(0);
  });
});

describe('relecture et publication', () => {
  it('ne publie pas une question qui n’a pas exactement une bonne réponse', async () => {
    const question = fixture.questions[0]!;
    await prisma.answer.updateMany({ where: { questionId: question.id }, data: { isCorrect: true } });
    const res = await reviewer.post(`/api/admin/questions/${question.id}/transition`).send({ to: 'PUBLISHED' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('invalid_answers');
    expect((await prisma.question.findUniqueOrThrow({ where: { id: question.id } })).status).toBe('IN_REVIEW');
    await prisma.answer.updateMany({ where: { questionId: question.id, position: { not: 2 } }, data: { isCorrect: false } });
    expect((await reviewer.post(`/api/admin/questions/${question.id}/transition`).send({ to: 'PUBLISHED' })).status).toBe(200);
  });

  it('deux modifications simultanées de la même version : une seule passe, l’autre est refusée', async () => {
    const question = fixture.questions[1]!;
    const { version } = await prisma.question.findUniqueOrThrow({ where: { id: question.id }, select: { version: true } });
    const [a, b] = await Promise.all([
      editor.patch(`/api/admin/questions/${question.id}`).send({ version, explanation: 'Première explication modifiée, assez longue.' }),
      reviewer.patch(`/api/admin/questions/${question.id}`).send({ version, explanation: 'Seconde explication modifiée, assez longue.' }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const after = await prisma.question.findUniqueOrThrow({ where: { id: question.id }, select: { version: true } });
    expect(after.version).toBe(version + 1);
    expect(await prisma.questionVersion.count({ where: { questionId: question.id } })).toBe(1);
  });

  it('refuse de valider une fiche modifiée depuis sa lecture', async () => {
    const sheet = await prisma.revisionSheet.create({
      data: {
        slug: `fiche-course-${fixture.suffix}`,
        topicId: fixture.topic.id,
        title: 'Fiche de test',
        summary: 'Résumé de la fiche de test, assez long.',
        keyPoints: ['Point 1', 'Point 2'],
        examples: [],
        vocabulary: [],
        sources: [],
        status: 'IN_REVIEW',
      },
    });
    // La validation lit la fiche, une modification passe juste avant l'écriture : la validation est refusée.
    const original = prisma.revisionSheet.findUnique.bind(prisma.revisionSheet);
    let intercepted = false;
    (prisma.revisionSheet as { findUnique: unknown }).findUnique = async (args: Parameters<typeof original>[0]) => {
      const row = await original(args);
      if (!intercepted) {
        intercepted = true;
        await prisma.revisionSheet.update({ where: { id: sheet.id }, data: { summary: 'Résumé changé pendant la relecture.' } });
      }
      return row;
    };
    try {
      const res = await reviewer.post(`/api/admin/sheets/${sheet.id}/transition`).send({ to: 'PUBLISHED' });
      expect(res.status).toBe(409);
    } finally {
      (prisma.revisionSheet as { findUnique: unknown }).findUnique = original;
    }
    expect((await prisma.revisionSheet.findUniqueOrThrow({ where: { id: sheet.id } })).status).toBe('IN_REVIEW');
  });
});

describe('import et lexique', () => {
  it('signale une référence déjà importée et une question trop longue pour le formulaire, sans bloquer les autres', async () => {
    const reference = `IMP-${fixture.suffix.slice(0, 2).toUpperCase().replace(/[^A-Z]/g, 'X')}X-002`;
    const question = (ref: string, statement = 'Énoncé importé de test ?') => ({
      reference: ref,
      type: 'ORIGINAL_KNOWLEDGE',
      statement,
      answers: ['Bonne réponse', 'Autre 1', 'Autre 2', 'Autre 3'],
      explanation: 'Explication importée, assez longue pour être valide.',
      confidence: 'high',
    });
    const body = { topic: fixture.topic.slug, pathSlugs: [fixture.path.slug] };
    const first = await editor.post('/api/admin/questions/import').send({ ...body, questions: [question(reference)] });
    expect(first.body.imported).toBe(1);
    const again = await editor
      .post('/api/admin/questions/import')
      .send({ ...body, questions: [question(reference), question(reference.replace(/002$/, '003'), `${'Très long énoncé '.repeat(50)}?`)] });
    expect(again.status).toBe(201);
    expect(again.body.imported).toBe(0);
    expect(again.body.results.map((result: { ok: boolean }) => result.ok)).toEqual([false, false]);
  });

  it('refuse de renommer un mot du lexique en un mot qui existe déjà', async () => {
    const suffix = randomUUID().slice(0, 6);
    const a = await editor.post('/api/admin/glossary').send({ term: `motA${suffix}`, definition: 'Première définition de test.' });
    const b = await editor.post('/api/admin/glossary').send({ term: `motB${suffix}`, definition: 'Seconde définition de test.' });
    glossaryIds.push(a.body.id, b.body.id);
    const res = await editor.patch(`/api/admin/glossary/${b.body.id}`).send({ term: `MOTA${suffix}` });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('duplicate_term');
  });
});

describe('statistiques', () => {
  it('compte inscriptions, acheteurs et commandes par canal et par parcours', async () => {
    const channel = `canal-${randomUUID().slice(0, 8)}`;
    const plan = await prisma.plan.findFirstOrThrow();
    for (const paid of [true, false, false]) {
      const user = await createUser();
      created.push(user.id);
      await prisma.user.update({ where: { id: user.id }, data: { acquisitionChannel: channel, pathId: fixture.path.id } });
      if (paid) {
        await prisma.order.create({
          data: { userId: user.id, planId: plan.id, amountCents: 1900, currency: 'EUR', provider: 'simulation', status: 'PAID', paidAt: new Date() },
        });
      }
    }
    const res = await editor.get('/api/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.byChannel.find((row: { channel: string }) => row.channel === channel)).toEqual({ channel, signups: 3, buyers: 1, conversion: 1 / 3 });
    expect(res.body.byPath.find((row: { pathCode: string }) => row.pathCode === fixture.path.code)).toMatchObject({ paid: 1 });
  });
});
