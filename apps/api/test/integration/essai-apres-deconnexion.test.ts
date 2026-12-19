import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Essai gardé après la déconnexion (audit conversion du 21/11/2026, P2-7) : un navigateur qui a utilisé son essai sans
// compte, puis s'est connecté, ne retrouve pas un essai neuf une fois déconnecté. Comme pour l'examen blanc gratuit
// (premium.test.ts, « après la connexion puis la déconnexion »). Essai réduit à 10 questions, offre gratuite assez large
// (20 questions par thème) pour que seul l'essai limite le visiteur : la configuration est lue au chargement.
process.env.ANONYMOUS_TRIAL_QUESTIONS = '10';
process.env.FREE_QUESTIONS_PER_TOPIC = '20';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { answerToken } = await import('../../src/questions/answer-ids.js');
const { PASSWORD, createTestPath, createUser, deleteTestPath, deleteUsers } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const createdIds: string[] = [];
const createdEmails: string[] = [];

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 14, situations: 1 });
});

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { in: createdEmails } }, select: { id: true } });
  await deleteUsers([...createdIds, ...users.map((user) => user.id)]);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

const list = (agent: request.Agent) => agent.get(`/api/training/questions?path=${fixture.path.slug}&mode=topic&topic=${fixture.topic.slug}&limit=20`);

const answer = (agent: request.Agent, question: (typeof fixture.questions)[number]) =>
  agent.post(`/api/training/questions/${question.id}/check`).send({ answerId: answerToken(question.answers[2]!.id) });

/** Réponses aux questions données, toutes acceptées. */
async function answerAll(agent: request.Agent, questions: typeof fixture.questions) {
  for (const question of questions) expect((await answer(agent, question)).status).toBe(200);
}

/** Cookie « essai » posé par la dernière réponse, tel que le navigateur le reçoit. */
const trialCookie = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((cookie) => cookie.startsWith('essai='));

async function newAccount() {
  const user = await createUser();
  createdIds.push(user.id);
  return user;
}

describe('essai sans compte après une déconnexion', () => {
  it('ne redonne pas un essai neuf au navigateur qui l’a terminé puis a créé un compte', async () => {
    const browser = request.agent(app);
    await answerAll(browser, fixture.questions.slice(0, 10));
    expect((await answer(browser, fixture.questions[10]!)).status).toBe(403);

    // Inscription sur le même navigateur : connecté tout de suite, l'essai passe au compte.
    const email = `essai-deconnexion-${Date.now()}@exemple.test`;
    createdEmails.push(email);
    const register = await browser.post('/api/auth/register').send({ email, password: PASSWORD, acceptTerms: true });
    expect(register.status).toBe(201);
    // Le cookie ne contient qu'un nombre, illisible par les scripts de la page.
    const cookie = trialCookie(register)!;
    expect(cookie).toMatch(/^essai=10;/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect((await list(browser)).body.access).toMatchObject({ trial: null, accountRequired: false });

    // Déconnecté : pas d'essai neuf, l'invitation à créer un compte s'affiche, une nouvelle question est refusée.
    expect((await browser.post('/api/auth/logout')).status).toBe(204);
    expect((await browser.get('/api/auth/me')).body.user).toBeNull();
    const after = await list(browser);
    expect(after.body.questions).toEqual([]);
    expect(after.body.access).toMatchObject({ accountRequired: true, trial: { questions: 10, remaining: 0 } });
    const refused = await answer(browser, fixture.questions[11]!);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('account_required');

    // Toutes les questions de l'essai sont restées au compte.
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    expect(await prisma.visitorQuestionState.count({ where: { learnerKey: `user:${user.id}` } })).toBe(10);
  });

  // Plusieurs connexions (empreintes scrypt) : plus lent quand toute la suite tourne en parallèle.
  it('garde le reste d’un essai commencé, et additionne les connexions successives', { timeout: 30_000 }, async () => {
    const browser = request.agent(app);
    const user = await newAccount();
    await answerAll(browser, fixture.questions.slice(0, 4));

    const login = await browser.post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(trialCookie(login)).toMatch(/^essai=4;/);
    expect((await browser.post('/api/auth/logout')).status).toBe(204);

    // Il reste 6 questions d'essai, pas 10 : une série en propose 6 nouvelles au plus.
    const series = await list(browser);
    expect(series.body.access.trial).toEqual({ questions: 10, remaining: 6 });
    expect(series.body.questions).toHaveLength(6);
    await answerAll(browser, fixture.questions.slice(4, 10));
    expect((await answer(browser, fixture.questions[10]!)).status).toBe(403);

    // Deuxième connexion : les 6 nouvelles s'ajoutent aux 4 premières. Déconnecté, l'essai reste terminé.
    const second = await browser.post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(trialCookie(second)).toMatch(/^essai=10;/);
    expect((await browser.post('/api/auth/logout')).status).toBe(204);
    expect((await list(browser)).body.access).toMatchObject({ accountRequired: true, trial: { remaining: 0 } });

    // Une connexion sans nouvelle réponse d'essai ne change pas le compte gardé.
    const third = await browser.post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(trialCookie(third)).toBeUndefined();
    expect((await browser.post('/api/auth/logout')).status).toBe(204);
    expect((await list(browser)).body.access.trial).toEqual({ questions: 10, remaining: 0 });
  });

  it('laisse l’essai entier au navigateur qui se connecte sans l’avoir commencé', async () => {
    const browser = request.agent(app);
    const user = await newAccount();
    const login = await browser.post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    expect(login.status).toBe(200);
    expect(trialCookie(login)).toBeUndefined();
    expect((await browser.post('/api/auth/logout')).status).toBe(204);

    const series = await list(browser);
    expect(series.body.access).toMatchObject({ accountRequired: false, trial: { questions: 10, remaining: 10 } });
    expect(series.body.questions).toHaveLength(10);
  });

  it('ne touche pas aux autres navigateurs, et ignore un cookie « essai » qui n’est pas un nombre', async () => {
    const other = await request(app).get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&limit=20`);
    expect(other.body.access.trial).toEqual({ questions: 10, remaining: 10 });

    const garbled = await request(app)
      .get(`/api/training/questions?path=${fixture.path.slug}&mode=mixed&limit=20`)
      .set('Cookie', 'essai=-5');
    expect(garbled.body.access.trial).toEqual({ questions: 10, remaining: 10 });
  });
});
