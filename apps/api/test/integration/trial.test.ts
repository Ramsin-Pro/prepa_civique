import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Essai sans compte : un visiteur anonyme fait 10 questions d'entraînement corrigées, tous modes confondus, puis un
// compte gratuit lui est demandé. Ce qu'il a fait pendant l'essai rejoint son compte à l'inscription.
// La configuration est lue au chargement : on la fixe avant d'importer l'application. L'offre gratuite est assez large
// (20 questions par thème) pour que seul l'essai limite le visiteur.
process.env.ANONYMOUS_TRIAL_QUESTIONS = '10';
process.env.FREE_QUESTIONS_PER_TOPIC = '20';
process.env.FREE_EXAMS = '1';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { answerToken } = await import('../../src/questions/answer-ids.js');
const { PASSWORD, createTestPath, deleteTestPath, deleteUsers } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const createdEmails: string[] = [];

beforeAll(async () => {
  // 14 questions de connaissance et 1 mise en situation, toutes ouvertes avec l'offre gratuite.
  fixture = await createTestPath({ knowledge: 14, situations: 1 });
});

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { in: createdEmails } }, select: { id: true } });
  await deleteUsers(users.map((user) => user.id));
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

const list = (agent: request.Agent) => agent.get(`/api/training/questions?path=${fixture.path.slug}&mode=topic&topic=${fixture.topic.slug}&limit=20`);

const answer = (agent: request.Agent, question: (typeof fixture.questions)[number]) =>
  agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: answerToken(question.answers[2]!.id) });

describe('essai sans compte', () => {
  it('propose au plus 10 questions, en corrige 10, puis demande un compte pour la 11e', async () => {
    const visitor = request.agent(app);
    const first = await list(visitor);
    expect(first.status).toBe(200);
    expect(first.body.questions).toHaveLength(10);
    expect(first.body.access).toMatchObject({ trial: { questions: 10, remaining: 10 }, accountRequired: false });

    // Chaque réponse est corrigée et expliquée ; le compteur de l'essai descend.
    const tried = fixture.questions.slice(0, 10);
    for (const [index, question] of tried.entries()) {
      const res = await answer(visitor, question);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ correct: true, explanation: question.explanation, trial: { questions: 10, remaining: 9 - index } });
    }

    // Une question déjà travaillée se rejoue (la série qui a épuisé l'essai se termine normalement), sans compter.
    const replay = await answer(visitor, tried[0]!);
    expect(replay.status).toBe(200);
    expect(replay.body.trial).toEqual({ questions: 10, remaining: 0 });

    // La 11e question, nouvelle, demande un compte : refusée avant toute correction, et rien n'est enregistré.
    const eleventh = await answer(visitor, fixture.questions[10]!);
    expect(eleventh.status).toBe(403);
    expect(eleventh.body.error.code).toBe('account_required');
    expect(eleventh.body).not.toHaveProperty('explanation');
    expect(await prisma.visitorQuestionState.count({ where: { questionId: fixture.questions[10]!.id } })).toBe(0);

    // Plus aucune série, quel que soit le mode : le site affiche l'invitation à créer un compte.
    for (const mode of ['topic', 'mixed', 'review', 'errors', 'favorites']) {
      const res = await visitor.get(`/api/training/questions?path=${fixture.path.slug}&mode=${mode}&topic=${fixture.topic.slug}`);
      expect(res.body.questions).toEqual([]);
      expect(res.body.access).toMatchObject({ accountRequired: true, trial: { questions: 10, remaining: 0 } });
    }
  });

  it('compte l’essai sur tous les modes : une série ne propose que les questions nouvelles restantes', async () => {
    const visitor = request.agent(app);
    for (const question of fixture.questions.slice(0, 7)) expect((await answer(visitor, question)).status).toBe(200);

    // Série mélangée : les 7 questions déjà vues restent rejouables, 3 nouvelles seulement.
    const series = await visitor.get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&limit=20`);
    const seen = new Set(fixture.questions.slice(0, 7).map((question) => question.id));
    const fresh = (series.body.questions as { id: number }[]).filter((question) => !seen.has(question.id));
    expect(fresh).toHaveLength(3);
    expect(series.body.access.trial).toEqual({ questions: 10, remaining: 3 });
  });

  it('ne s’applique pas à un visiteur sans cookie qui n’a encore rien fait', async () => {
    const res = await request(app).get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&limit=20`);
    expect(res.body.questions).toHaveLength(10);
    expect(res.body.access.trial).toEqual({ questions: 10, remaining: 10 });
  });
});

describe('inscription après l’essai', () => {
  it('rattache au compte la progression faite sans compte, sur le même navigateur, et lève la limite de l’essai', async () => {
    const browser = request.agent(app);
    for (const question of fixture.questions.slice(0, 10)) expect((await answer(browser, question)).status).toBe(200);
    expect((await answer(browser, fixture.questions[10]!)).status).toBe(403);

    // Inscription sur le même navigateur (le cookie du visiteur est envoyé) : connecté tout de suite, sans passer par
    // la confirmation de l'email (décision n° 31).
    const email = `essai-${Date.now()}@exemple.test`;
    createdEmails.push(email);
    expect((await browser.post('/api/auth/register').send({ email, password: PASSWORD, acceptTerms: true })).status).toBe(201);
    expect((await browser.get('/api/auth/me')).body.user).toMatchObject({ email, emailVerified: false });

    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const moved = await prisma.visitorQuestionState.findMany({ where: { learnerKey: `user:${user.id}` }, select: { questionId: true } });
    expect(moved.map((state) => state.questionId).sort((a, b) => a - b)).toEqual(
      fixture.questions.slice(0, 10).map((question) => question.id).sort((a, b) => a - b),
    );

    // Avec le compte : plus d'essai, les questions suivantes s'ouvrent, et la progression est là.
    const series = await list(browser);
    expect(series.body.access).toMatchObject({ trial: null, accountRequired: false });
    expect(series.body.questions.length).toBeGreaterThan(10);
    const eleventh = await answer(browser, fixture.questions[10]!);
    expect(eleventh.status).toBe(200);
    expect(eleventh.body.trial).toBeNull();
    const progress = await browser.get(`/api/progress?path=${fixture.path.slug}`);
    expect(progress.body.totals.seen).toBe(11);
  });
});
