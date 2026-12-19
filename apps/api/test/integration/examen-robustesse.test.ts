import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Robustesse de l'examen blanc (audit du 21/11/2026) : départs simultanés, mode changé en cours, examen abandonné
// corrigé après la fin du temps, réponse et fin d'examen au même moment, aucune correction pendant la marge de latence.
// Toutes les questions sont ouvertes avec l'offre gratuite, pour isoler les règles de l'examen.
process.env.FREE_QUESTIONS_PER_TOPIC = '100';
process.env.FREE_EXAMS = '1';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { ANSWER_GRACE_MS } = await import('../../src/questions/logic.js');
const { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];
const MINUTE = 60 * 1000;
const EXAM_SECONDS = 45 * 60;

type ExamQuestion = { id: number; answers: { id: string; text: string }[] };
type Exam = { id: string; startedAt: string; expiresAt: string; questions: ExamQuestion[] };

async function newLearner({ premium = false } = {}) {
  const user = await createUser();
  created.push(user.id);
  if (premium) {
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 30 * 24 * 60 * MINUTE) } });
  }
  return { user, agent: await loginAs(app, user.email) };
}

function clockAt(time: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(time);
}

/** Proposition juste d'une question de l'examen, retrouvée par son texte dans le contenu de test. */
function correctToken(question: ExamQuestion) {
  const source = fixture.questions.find((candidate) => candidate.id === question.id)!;
  const text = source.answers.find((answer) => answer.isCorrect)!.text;
  return question.answers.find((answer) => answer.text === text)!.id;
}

const start = (agent: request.Agent, body: object = {}) => agent.post('/api/exams').send({ path: fixture.path.slug, ...body });

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 6, situations: 2 });
  await prisma.examTemplate.create({
    data: { pathId: fixture.path.id, version: 1, knowledgeCount: 3, situationCount: 1, durationSeconds: EXAM_SECONDS, passThreshold: 3, active: true },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await deleteUsers(created);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('départ de l’examen', () => {
  it('trois départs simultanés (double clic, onglets) ne créent qu’un examen et ne consomment l’examen gratuit qu’une fois', async () => {
    const { user, agent } = await newLearner();
    const responses = await Promise.all([start(agent), start(agent), start(agent)]);
    expect(responses.map((res) => res.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(responses.map((res) => res.body.id)).size).toBe(1);
    expect(await prisma.examAttempt.count({ where: { learnerKey: `user:${user.id}` } })).toBe(1);

    // L'examen terminé, l'offre gratuite est épuisée : un nouveau départ est refusé.
    await agent.post(`/api/exams/${responses[0]!.body.id}/finish`).expect(200);
    const again = await start(agent);
    expect(again.status).toBe(403);
    expect(again.body.error.code).toBe('premium_required');
  });

  it('refuse un autre mode tant qu’un examen est en cours, sans en créer un second', async () => {
    const { user, agent } = await newLearner({ premium: true });
    const real = await start(agent);
    expect(real.status).toBe(201);
    const custom = await start(agent, { mode: 'custom', options: { timing: 'untimed' } });
    expect(custom.status).toBe(409);
    expect(custom.body.error.code).toBe('exam_in_progress');
    expect(await prisma.examAttempt.count({ where: { learnerKey: `user:${user.id}` } })).toBe(1);

    // Terminé, l'examen laisse la place à un examen personnalisé.
    await agent.post(`/api/exams/${real.body.id}/finish`).expect(200);
    expect((await start(agent, { mode: 'custom', options: { timing: 'untimed' } })).status).toBe(201);
  });
});

describe('examen abandonné', () => {
  it('est corrigé avec les réponses enregistrées une fois le temps écoulé, et rejoint l’historique', async () => {
    const { user, agent } = await newLearner();
    const exam = (await start(agent)).body as Exam;
    const first = exam.questions[0]!;
    await agent.put(`/api/exams/${exam.id}/answers/${first.id}`).send({ answerId: correctToken(first) }).expect(204);

    // Onglet fermé : personne ne demande la fin. Le temps passé, la liste corrige l'examen.
    clockAt(new Date(exam.expiresAt).getTime() + ANSWER_GRACE_MS + MINUTE);
    const history = await agent.get('/api/exams').query({ path: fixture.path.slug });
    expect(history.body.active).toBeNull();
    expect(history.body.finished).toEqual([expect.objectContaining({ id: exam.id, score: 1, mode: 'real', thresholdReached: false })]);

    const row = await prisma.examAttempt.findUniqueOrThrow({ where: { id: exam.id }, select: { endedAt: true, score: true } });
    expect(row).toEqual({ endedAt: new Date(exam.expiresAt), score: 1 });
    // La réponse donnée nourrit la répétition espacée ; les questions sans réponse restent à découvrir.
    expect(await prisma.visitorQuestionState.count({ where: { learnerKey: `user:${user.id}` } })).toBe(1);

    const view = await agent.get(`/api/exams/${exam.id}`);
    expect(view.body.result).toMatchObject({ score: 1, total: 4 });
  });

  it('un examen encore dans son temps n’est pas corrigé par la liste', async () => {
    const { agent } = await newLearner({ premium: true });
    const exam = (await start(agent)).body as Exam;
    clockAt(new Date(exam.startedAt).getTime() + 10 * MINUTE);
    const history = await agent.get('/api/exams').query({ path: fixture.path.slug });
    expect(history.body.active).toMatchObject({ id: exam.id });
    expect(await prisma.examAttempt.findUniqueOrThrow({ where: { id: exam.id }, select: { endedAt: true } })).toEqual({ endedAt: null });
  });
});

describe('réponses et fin de l’examen', () => {
  it('refuse une réponse après la fin, et ne change jamais une réponse après le calcul du score', async () => {
    const { agent } = await newLearner({ premium: true });
    const exam = (await start(agent)).body as Exam;

    // Réponses et fin envoyées en même temps : le score enregistré correspond exactement aux réponses gardées.
    const puts = exam.questions.map((question) =>
      agent.put(`/api/exams/${exam.id}/answers/${question.id}`).send({ answerId: correctToken(question) }),
    );
    const [finish, ...answers] = await Promise.all([agent.post(`/api/exams/${exam.id}/finish`), ...puts]);
    expect(finish.status).toBe(200);
    for (const res of answers) expect([204, 409]).toContain(res.status);

    const row = await prisma.examAttempt.findUniqueOrThrow({
      where: { id: exam.id },
      select: { score: true, endedAt: true, items: { select: { answerId: true, answeredAt: true, isCorrect: true } } },
    });
    const kept = row.items.filter((item) => item.answerId !== null);
    expect(row.score).toBe(kept.length);
    expect(row.items.every((item) => item.isCorrect === (item.answerId !== null))).toBe(true);
    expect(kept.every((item) => item.answeredAt! <= row.endedAt!)).toBe(true);
    expect((await agent.get(`/api/exams/${exam.id}`)).body.result.score).toBe(row.score);

    const late = await agent.put(`/api/exams/${exam.id}/answers/${exam.questions[0]!.id}`).send({ answerId: null });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('exam_finished');
  });
});

describe('session expirée', () => {
  it('répond 401 sans session pour l’examen d’un compte, 404 pour un autre compte connecté', async () => {
    const { agent } = await newLearner({ premium: true });
    const exam = (await start(agent)).body as Exam;
    const question = exam.questions[0]!;

    const anonymous = request(app);
    for (const res of [
      await anonymous.get(`/api/exams/${exam.id}`),
      await anonymous.put(`/api/exams/${exam.id}/answers/${question.id}`).send({ answerId: correctToken(question) }),
      await anonymous.post(`/api/exams/${exam.id}/finish`),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('unauthenticated');
    }

    const { agent: other } = await newLearner({ premium: true });
    expect((await other.get(`/api/exams/${exam.id}`)).status).toBe(404);
    expect((await other.post(`/api/exams/${exam.id}/finish`)).status).toBe(404);
    // Examen inconnu, sans session : 404, comme avant.
    expect((await anonymous.get('/api/exams/00000000-0000-4000-8000-000000000000')).status).toBe(404);
    // Rien n'a changé pour l'examen : il reste en cours pour son auteur.
    expect((await agent.get(`/api/exams/${exam.id}`)).body.endedAt).toBeNull();
  });
});

describe('aucune correction pendant l’examen', () => {
  it('l’entraînement, la révélation et l’audio de la correction refusent une question de l’examen pendant la marge de latence', async () => {
    const { agent } = await newLearner({ premium: true });
    const exam = (await start(agent)).body as Exam;
    const question = exam.questions[0]!;

    // Le temps est écoulé, mais une réponse est encore acceptée pendant la marge : aucune correction ne doit sortir.
    clockAt(new Date(exam.expiresAt).getTime() + ANSWER_GRACE_MS / 2);
    const check = await agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: question.answers[0]!.id });
    expect(check.status).toBe(409);
    expect(check.body.error.code).toBe('exam_in_progress');
    expect((await agent.get(`/api/training/questions/${question.id}/reveal`)).status).toBe(409);
    expect((await agent.get(`/api/speech/correction/${question.id}?ecoute=1`)).status).toBe(409);
    expect((await agent.put(`/api/exams/${exam.id}/answers/${question.id}`).send({ answerId: correctToken(question) })).status).toBe(204);

    // Réponse donnée juste avant la fin, envoyée après une courte coupure : encore acceptée à 15 s, toujours sans correction.
    clockAt(new Date(exam.expiresAt).getTime() + 15_000);
    expect(ANSWER_GRACE_MS).toBeGreaterThanOrEqual(20_000);
    expect((await agent.put(`/api/exams/${exam.id}/answers/${exam.questions[1]!.id}`).send({ answerId: correctToken(exam.questions[1]!) })).status).toBe(204);
    expect((await agent.get(`/api/training/questions/${exam.questions[1]!.id}/reveal`)).status).toBe(409);

    // La marge passée : réponse refusée, et l'examen est corrigé.
    clockAt(new Date(exam.expiresAt).getTime() + ANSWER_GRACE_MS + 1000);
    expect((await agent.put(`/api/exams/${exam.id}/answers/${question.id}`).send({ answerId: null })).status).toBe(409);
  });

  it('les séries d’entraînement ne proposent pas les questions de l’examen en cours', async () => {
    const { agent } = await newLearner({ premium: true });
    const exam = (await start(agent)).body as Exam;
    const inExam = new Set(exam.questions.map((question) => question.id));
    const series = await agent.get('/api/training/questions').query({ path: fixture.path.slug, mode: 'mixed', limit: 40 });
    expect(series.status).toBe(200);
    const ids = (series.body.questions as { id: number }[]).map((question) => question.id);
    expect(ids.length).toBe(fixture.questions.length - inExam.size);
    expect(ids.some((id) => inExam.has(id))).toBe(false);

    await agent.post(`/api/exams/${exam.id}/finish`).expect(200);
    const after = await agent.get('/api/training/questions').query({ path: fixture.path.slug, mode: 'mixed', limit: 40 });
    expect(after.body.questions).toHaveLength(fixture.questions.length);
  });
});
