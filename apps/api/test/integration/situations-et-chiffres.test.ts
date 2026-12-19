import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Audit du 21/11/2026 : expliquer le nombre de questions d'un parcours (P1-6), par type de question, et la série
// « Mises en situation » (R10), qui ne propose que des mises en situation avec l'offre gratuite et l'essai habituels.
// La configuration est lue au chargement : on fixe l'offre gratuite et l'essai avant d'importer l'application.
process.env.FREE_QUESTIONS_PER_TOPIC = '2';
process.env.FREE_EXAMS = '1';
process.env.ANONYMOUS_TRIAL_QUESTIONS = '3';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs, newVisitor } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];
let officialId = 0;

type Listed = { id: number; type: string; scenePlace: string | null };

/** Question créée directement en base, sur le thème et le parcours de test. */
async function addQuestion(reference: string, type: 'OFFICIAL_KNOWLEDGE' | 'ORIGINAL_SITUATION', status: 'PUBLISHED' | 'DRAFT' | 'ARCHIVED') {
  return prisma.question.create({
    data: {
      reference,
      type,
      status,
      statement: `Question ${reference}`,
      explanation: 'Explication de test, assez longue pour être valide.',
      topicId: fixture.topic.id,
      notion: 'notion-de-test',
      paths: { create: { pathId: fixture.path.id } },
      answers: { create: [0, 1, 2, 3].map((position) => ({ text: `Réponse ${position}`, isCorrect: position === 2, position })) },
    },
  });
}

/** Série « Mises en situation » d'un visiteur ou d'un compte (agent connecté), avec le cookie d'un visiteur préparé. */
const situations = (client: { get(url: string): request.Test }, cookie?: string) => {
  const req = client.get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&type=situation&limit=10`);
  return cookie ? req.set('Cookie', cookie) : req;
};

beforeAll(async () => {
  // 1 question de connaissance rédigée par l'équipe (000), puis 3 mises en situation (001 à 003). L'offre gratuite ouvre
  // les 2 premières du thème, par ordre de référence : la question 000 et la mise en situation 001.
  fixture = await createTestPath({ knowledge: 1, situations: 3 });
  // Une question de la liste officielle, publiée : sa référence la range après les autres, hors de l'offre gratuite.
  officialId = (await addQuestion(`TEST-${fixture.suffix}-900`, 'OFFICIAL_KNOWLEDGE', 'PUBLISHED')).id;
  // Ni un brouillon ni une question archivée ne comptent, quel que soit leur type.
  await addQuestion(`TEST-${fixture.suffix}-901`, 'ORIGINAL_SITUATION', 'DRAFT');
  await addQuestion(`TEST-${fixture.suffix}-902`, 'OFFICIAL_KNOWLEDGE', 'ARCHIVED');
  const situation = fixture.questions.find((question) => question.type === 'ORIGINAL_SITUATION')!;
  await prisma.question.update({ where: { id: situation.id }, data: { scenePlace: 'mairie' } });
});

afterAll(async () => {
  await deleteUsers(created);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('nombre de questions par type (P1-6)', () => {
  const expected = { OFFICIAL_KNOWLEDGE: 1, ORIGINAL_KNOWLEDGE: 1, ORIGINAL_SITUATION: 3 };

  it('est donné par la page du parcours, et sa somme est le total des thèmes', async () => {
    const res = await request(app).get(`/api/paths/${fixture.path.slug}`);
    expect(res.status).toBe(200);
    expect(res.body.questionsByType).toEqual(expected);
    const total = (res.body.topics as { questionCount: number }[]).reduce((sum, topic) => sum + topic.questionCount, 0);
    expect(total).toBe(5);
  });

  it('est donné pour chaque parcours de la liste', async () => {
    const res = await request(app).get('/api/paths');
    expect(res.status).toBe(200);
    const paths = res.body as { slug: string; questionsByType: Record<string, number> }[];
    expect(paths.find((path) => path.slug === fixture.path.slug)?.questionsByType).toEqual(expected);
    for (const path of paths) {
      expect(Object.keys(path.questionsByType).sort()).toEqual(['OFFICIAL_KNOWLEDGE', 'ORIGINAL_KNOWLEDGE', 'ORIGINAL_SITUATION']);
    }
  });
});

describe('série « Mises en situation » (R10)', () => {
  it('ne propose que des mises en situation, avec leur lieu, et seulement celles de l’offre gratuite', async () => {
    const res = await situations(request(app));
    expect(res.status).toBe(200);
    const questions = res.body.questions as Listed[];
    // Offre gratuite : une seule mise en situation ouverte, les deux autres sont annoncées avec le Premium.
    expect(questions).toHaveLength(1);
    expect(questions[0]).toMatchObject({ type: 'ORIGINAL_SITUATION', scenePlace: 'mairie' });
    expect(res.body.access).toMatchObject({ premium: false, locked: 2, trial: { questions: 3, remaining: 3 }, accountRequired: false });
  });

  it('propose toutes les mises en situation en Premium, jamais une question de connaissance', async () => {
    const user = await createUser();
    created.push(user.id);
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) } });
    const agent = await loginAs(app, user.email);
    const res = await situations(agent);
    expect(res.status).toBe(200);
    const questions = res.body.questions as Listed[];
    expect(questions).toHaveLength(3);
    expect(questions.every((question) => question.type === 'ORIGINAL_SITUATION')).toBe(true);
    expect(questions.map((question) => question.id)).not.toContain(officialId);
    expect(res.body.access).toMatchObject({ premium: true, locked: 0 });
  });

  it('s’arrête avec l’essai sans compte, comme toute série', async () => {
    const visitor = newVisitor();
    // Trois questions déjà travaillées sans compte : l'essai (3 questions) est terminé.
    const now = new Date();
    await prisma.visitorQuestionState.createMany({
      data: fixture.questions.slice(0, 3).map((question) => ({
        learnerKey: visitor.learnerKey,
        questionId: question.id,
        lastCorrect: true,
        lastAnsweredAt: now,
        dueAt: now,
      })),
    });
    const res = await situations(request(app), visitor.cookie);
    expect(res.status).toBe(200);
    expect(res.body.questions).toEqual([]);
    expect(res.body.access).toMatchObject({ accountRequired: true, trial: { questions: 3, remaining: 0 } });
  });

  it('refuse un type inconnu', async () => {
    const res = await request(app).get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&type=officielle`);
    expect(res.status).toBe(400);
  });

  it('laisse les autres séries inchangées : sans filtre, les questions de connaissance restent proposées', async () => {
    const res = await request(app).get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&limit=10`);
    expect(res.status).toBe(200);
    const types = new Set((res.body.questions as Listed[]).map((question) => question.type));
    expect(types).toEqual(new Set(['ORIGINAL_KNOWLEDGE', 'ORIGINAL_SITUATION']));
  });
});
