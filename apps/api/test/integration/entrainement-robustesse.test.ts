import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Robustesse de l'entraînement (audit du 21/11/2026) : réponse envoyée deux fois (double clic, coupure de connexion),
// paramètres de série démesurés, et offre gratuite qui tient même quand on demande des questions précises.
process.env.FREE_QUESTIONS_PER_TOPIC = '2';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { dailyFingerprint } = await import('../../src/audit.js');
const { answerToken } = await import('../../src/questions/answer-ids.js');
const { REPLAY_WINDOW_MS } = await import('../../src/questions/progress.js');
const { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];

async function newLearner({ premium = false } = {}) {
  const user = await createUser();
  created.push(user.id);
  if (premium) {
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) } });
  }
  return { user, agent: await loginAs(app, user.email) };
}

/** Identifiant opaque d'une proposition, tel que la série l'envoie, retrouvé par son texte. */
async function tokens(agent: Awaited<ReturnType<typeof newLearner>>['agent'], questionId: number) {
  const res = await agent.get('/api/training/questions').query({ path: fixture.path.slug, mode: 'mixed', ids: String(questionId) });
  const question = (res.body.questions as { id: number; answers: { id: string; text: string }[] }[])[0]!;
  const source = fixture.questions.find((candidate) => candidate.id === questionId)!;
  const correctText = source.answers.find((answer) => answer.isCorrect)!.text;
  return {
    right: question.answers.find((answer) => answer.text === correctText)!.id,
    wrong: question.answers.find((answer) => answer.text !== correctText)!.id,
  };
}

const trainingAnswers = (userId: string) => {
  const now = new Date();
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return prisma.analyticsEvent.count({ where: { type: 'training_answer', learnerKey: dailyFingerprint(`user:${userId}`, day) } });
};

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 5, situations: 0 });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await deleteUsers(created);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('réponse envoyée deux fois', () => {
  it('ne fait monter la question que d’une boîte et ne compte qu’une réponse', async () => {
    const { user, agent } = await newLearner({ premium: true });
    const question = fixture.questions[0]!;
    const { right } = await tokens(agent, question.id);

    const first = await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: right });
    const again = await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: right });
    expect(first.status).toBe(200);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ correct: true, correctAnswerId: right, nextReviewAt: first.body.nextReviewAt });

    const state = await prisma.visitorQuestionState.findUniqueOrThrow({
      where: { learnerKey_questionId: { learnerKey: `user:${user.id}`, questionId: question.id } },
    });
    expect(state).toMatchObject({ box: 2, attempts: 1, correctCount: 1 });
    expect(await trainingAnswers(user.id)).toBe(1);

    // Deux envois simultanés : le même état, sans erreur.
    const parallel = await Promise.all(
      [1, 2, 3].map(() => agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: right })),
    );
    expect(parallel.map((res) => res.status)).toEqual([200, 200, 200]);
    expect(
      await prisma.visitorQuestionState.findUniqueOrThrow({
        where: { learnerKey_questionId: { learnerKey: `user:${user.id}`, questionId: question.id } },
        select: { box: true, attempts: true },
      }),
    ).toEqual({ box: 2, attempts: 1 });
  });

  it('compte une réponse différente, et la même réponse une fois le délai passé', async () => {
    const { user, agent } = await newLearner({ premium: true });
    const question = fixture.questions[1]!;
    const { right, wrong } = await tokens(agent, question.id);
    const key = { learnerKey_questionId: { learnerKey: `user:${user.id}`, questionId: question.id } };

    await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: wrong }).expect(200);
    await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: right }).expect(200);
    expect(await prisma.visitorQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({ box: 2, attempts: 2, correctCount: 1 });

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + REPLAY_WINDOW_MS + 1000);
    await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: right }).expect(200);
    expect(await prisma.visitorQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({ box: 3, attempts: 3, correctCount: 2 });
  });
});

describe('clé Idempotency-Key (coupure de connexion)', () => {
  it('une même clé n’a aucun effet en double, même longtemps après la règle des 60 s', async () => {
    const { user, agent } = await newLearner({ premium: true });
    const question = fixture.questions[2]!;
    const { right } = await tokens(agent, question.id);
    const key = { learnerKey_questionId: { learnerKey: `user:${user.id}`, questionId: question.id } };
    const send = (idempotencyKey: string) =>
      agent.post(`/api/training/questions/${question.id}/check`).set('Idempotency-Key', idempotencyKey).send({ answerId: right });

    // Envois simultanés avec la même clé (le site renvoie pendant que le premier envoi est encore en route).
    const first = await Promise.all([send('reponse-0001-aaaa'), send('reponse-0001-aaaa')]);
    expect(first.map((res) => res.status)).toEqual([200, 200]);
    expect(await prisma.visitorQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({ box: 2, attempts: 1 });

    // Une longue coupure : la même clé arrive dix minutes plus tard, sans rien enregistrer de nouveau.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + REPLAY_WINDOW_MS + 10 * 60 * 1000);
    const late = await send('reponse-0001-aaaa');
    expect(late.status).toBe(200);
    expect(late.body).toMatchObject({ correct: true, nextReviewAt: first[0]!.body.nextReviewAt });
    expect(await prisma.visitorQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({ box: 2, attempts: 1 });
    expect(await trainingAnswers(user.id)).toBe(1);

    // Une nouvelle réponse (autre clé) compte normalement.
    expect((await send('reponse-0002-bbbb')).status).toBe(200);
    expect(await prisma.visitorQuestionState.findUniqueOrThrow({ where: key })).toMatchObject({ box: 3, attempts: 2 });
  });

  it('refuse une clé démesurée ou aux caractères inattendus', async () => {
    const { agent } = await newLearner({ premium: true });
    const question = fixture.questions[3]!;
    const { right } = await tokens(agent, question.id);
    for (const bad of ['x'.repeat(129), 'court', 'clé avec espaces']) {
      const res = await agent.post(`/api/training/questions/${question.id}/check`).set('Idempotency-Key', bad).send({ answerId: right });
      expect(res.status).toBe(400);
    }
  });
});

describe('paramètres d’une série', () => {
  it('refuse les valeurs démesurées', async () => {
    const { agent } = await newLearner();
    const base = { path: fixture.path.slug, mode: 'mixed' };
    const tooMany = Array.from({ length: 41 }, (_, index) => index + 1).join(',');
    for (const query of [
      { ...base, notion: 'x'.repeat(500) },
      { ...base, ids: tooMany },
      { ...base, ids: '1,abc' },
      { ...base, limit: '1000' },
      { ...base, type: 'connaissance' },
      { path: 'p'.repeat(500) },
    ]) {
      expect((await agent.get('/api/training/questions').query(query)).status).toBe(400);
    }
  });

  it('ne donne pas plus que l’offre gratuite quand on demande des questions précises', async () => {
    const { agent } = await newLearner();
    const ids = fixture.questions.map((question) => question.id).join(',');
    const res = await agent.get('/api/training/questions').query({ path: fixture.path.slug, mode: 'mixed', ids });
    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(2);
    expect(res.body.access.locked).toBe(fixture.questions.length - 2);

    const served = new Set((res.body.questions as { id: number }[]).map((question) => question.id));
    const locked = fixture.questions.find((question) => !served.has(question.id))!;
    const check = await agent.post(`/api/training/questions/${locked.id}/check`).send({ answerId: answerToken(locked.answers[0]!.id) });
    expect(check.status).toBe(403);
    expect(check.body.error.code).toBe('premium_required');
  });
});
