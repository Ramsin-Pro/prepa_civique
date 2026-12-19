import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Inscription allégée (décision n° 31) : une nouvelle adresse est connectée tout de suite et retrouve sa progression
// d'essai ; l'adresse reste à confirmer avant tout achat. La confirmation ne connecte toujours pas un autre navigateur
// (décision n° 27). Paiement simulé : la configuration est lue au chargement, on la fixe avant d'importer l'application.
delete process.env.STRIPE_SECRET_KEY;

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { outbox } = await import('../../src/mail/mailer.js');
const { PASSWORD, createTestPath, createUser, deleteTestPath, deleteUsers, lastToken, loginAs, newVisitor } = await import('./helpers.js');

const app = createApp();
const created: string[] = [];
const PASS = 'pass-test-inscription';
const PACK = 'pack-test-inscription';
let fixture: Awaited<ReturnType<typeof createTestPath>>;

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 1, situations: 0 });
  await prisma.plan.upsert({
    where: { code: PASS },
    create: { code: PASS, name: 'Pass de test', description: 'Test', priceCents: 1200, durationDays: 90, active: false },
    update: {},
  });
  await prisma.plan.upsert({
    where: { code: PACK },
    create: {
      code: PACK,
      name: 'Pack de test',
      description: 'Deux places de test',
      priceCents: 1200,
      durationDays: 180,
      active: false,
      audience: 'ORGANIZATION',
      seats: 2,
      activationDays: 365,
    },
    update: {},
  });
});

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { endsWith: '@allegee.test' } }, select: { id: true } });
  await deleteUsers([...created, ...users.map((user) => user.id)]);
  await prisma.plan.deleteMany({ where: { code: { in: [PASS, PACK] } } });
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

const newEmail = () => `${randomUUID().slice(0, 10)}@allegee.test`;
const hasSessionCookie = (res: request.Response) => String(res.headers['set-cookie'] ?? '').includes('session=');

/** Inscription d'une nouvelle adresse depuis un navigateur (agent) : il en ressort connecté. */
async function signUp(agent = request.agent(app), email = newEmail()) {
  const res = await agent.post('/api/auth/register').send({ email, password: PASSWORD, acceptTerms: true });
  return { agent, email, res };
}

/** Commandes (pass individuel et pack de structure), l'offre de test activée le temps de l'appel. */
async function buyPass(agent: request.Agent) {
  await prisma.plan.update({ where: { code: PASS }, data: { active: true } });
  try {
    return await agent.post('/api/checkout').send({ planCode: PASS, salesTermsAccepted: true, waiverAccepted: true });
  } finally {
    await prisma.plan.update({ where: { code: PASS }, data: { active: false } });
  }
}

async function buyPack(agent: request.Agent) {
  await prisma.plan.update({ where: { code: PACK }, data: { active: true } });
  try {
    return await agent.post('/api/organizations/checkout').send({
      planCode: PACK,
      organization: { name: 'Association Test Inscription', kind: 'association', city: 'Lyon', contactName: 'Camille Test' },
      salesTermsAccepted: true,
    });
  } finally {
    await prisma.plan.update({ where: { code: PACK }, data: { active: false } });
  }
}

describe('inscription d’une nouvelle adresse', () => {
  it('connecte tout de suite, sans passer par la confirmation, avec un compte d’apprenant', async () => {
    const { agent, email, res } = await signUp();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ status: 'signed_in', emailVerified: false });
    expect(hasSessionCookie(res)).toBe(true);

    const me = await agent.get('/api/auth/me');
    expect(me.body.user).toMatchObject({ email, emailVerified: false, role: 'LEARNER', staff: false });
    // L'email de confirmation part quand même.
    expect(outbox.filter((mail) => mail.to === email).map((mail) => mail.subject)).toEqual(['Confirmez votre adresse email']);
  });

  it('ferme la session déjà ouverte sur le navigateur et en ouvre une nouvelle (rotation, comme à la connexion)', async () => {
    const other = await createUser();
    created.push(other.id);
    const agent = await loginAs(app, other.email);
    const before = await prisma.session.count({ where: { userId: other.id } });
    expect(before).toBe(1);

    const { email, res } = await signUp(agent);
    expect(res.status).toBe(201);
    expect(await prisma.session.count({ where: { userId: other.id } })).toBe(0);
    expect((await agent.get('/api/auth/me')).body.user).toMatchObject({ email });
  });

  it('rattache au compte la progression faite pendant l’essai', async () => {
    const visitor = newVisitor();
    const question = fixture.questions[0]!;
    await prisma.visitorQuestionState.create({
      data: {
        learnerKey: visitor.learnerKey,
        questionId: question.id,
        box: 2,
        attempts: 1,
        correctCount: 1,
        lastCorrect: true,
        lastAnsweredAt: new Date(),
        dueAt: new Date(),
      },
    });

    const email = newEmail();
    const res = await request(app).post('/api/auth/register').set('Cookie', visitor.cookie).send({ email, password: PASSWORD, acceptTerms: true });
    expect(res.status).toBe(201);
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const moved = await prisma.visitorQuestionState.findMany({ where: { learnerKey: `user:${user.id}` }, select: { questionId: true } });
    expect(moved.map((state) => state.questionId)).toEqual([question.id]);
    expect(await prisma.visitorQuestionState.count({ where: { learnerKey: visitor.learnerKey } })).toBe(0);
  });
});

describe('adresse déjà inscrite', () => {
  it('ne connecte pas, répond comme pour toute demande et prévient la personne par email', async () => {
    const owner = await createUser();
    created.push(owner.id);
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({ email: owner.email, password: 'un autre mot de passe', acceptTerms: true });
    expect(res.status).toBe(202);
    expect(res.body).toEqual({ status: 'accepted', message: 'Si l’adresse est valide, vous allez recevoir un email.' });
    expect(hasSessionCookie(res)).toBe(false);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
    expect(await prisma.session.count({ where: { userId: owner.id } })).toBe(0);
    expect(outbox.filter((mail) => mail.to === owner.email).map((mail) => mail.subject)).toEqual(['Vous avez déjà un compte']);
  });

  it('ne connecte pas non plus un compte créé mais pas encore confirmé', async () => {
    const { email } = await signUp();
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send({ email, password: 'un autre mot de passe', acceptTerms: true });
    expect(res.status).toBe(202);
    expect(hasSessionCookie(res)).toBe(false);
    expect((await agent.get('/api/auth/me')).body.user).toBeNull();
  });
});

describe('adresse à confirmer', () => {
  it('refuse le paiement (pass et pack de structure) et l’activation d’une place, puis les accepte après la confirmation', async () => {
    const { agent, email } = await signUp();

    const pass = await buyPass(agent);
    expect(pass.status).toBe(403);
    expect(pass.body.error.code).toBe('email_not_verified');
    const pack = await buyPack(agent);
    expect(pack.status).toBe(403);
    expect(pack.body.error.code).toBe('email_not_verified');
    const join = await agent.post('/api/organizations/join').send({ code: 'ABCDEFGH' });
    expect(join.status).toBe(403);
    expect(join.body.error.code).toBe('email_not_verified');
    expect(await prisma.order.count({ where: { user: { email } } })).toBe(0);

    // Confirmation sur le même navigateur : la session reste ouverte, l'adresse est confirmée.
    const verified = await agent.post('/api/auth/verify-email').send({ token: lastToken(email) });
    expect(verified.body).toEqual({ ok: true, signedIn: true });
    expect((await agent.get('/api/auth/me')).body.user).toMatchObject({ email, emailVerified: true });

    expect((await buyPass(agent)).status).toBe(201);
    expect((await buyPack(agent)).status).toBe(201);
  });

  it('confirmée depuis un autre navigateur, l’adresse ne connecte pas ce navigateur', async () => {
    const { agent, email } = await signUp();
    const elsewhere = request.agent(app);
    const verified = await elsewhere.post('/api/auth/verify-email').send({ token: lastToken(email) });
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({ ok: true, signedIn: false });
    expect(hasSessionCookie(verified)).toBe(false);
    expect((await elsewhere.get('/api/auth/me')).body.user).toBeNull();
    // Le navigateur de l'inscription reste connecté et voit l'adresse confirmée.
    expect((await agent.get('/api/auth/me')).body.user).toMatchObject({ email, emailVerified: true });
  });

  it('limite le renvoi du lien : une minute entre deux emails, 5 par jour', async () => {
    const { agent, email } = await signUp();
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    const mails = () => outbox.filter((mail) => mail.to === email).length;
    const ageTokens = () =>
      prisma.emailToken.updateMany({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 2 * 60 * 1000) } });

    // Juste après l'inscription : la personne connectée apprend pourquoi rien ne part.
    const tooSoon = await agent.post('/api/auth/resend-verification').send({ email });
    expect(tooSoon.status).toBe(429);
    expect(tooSoon.body.error.code).toBe('too_many_attempts');
    // Sans session, la réponse reste générique et aucun email ne part.
    const anonymous = await request(app).post('/api/auth/resend-verification').send({ email });
    expect(anonymous.status).toBe(202);
    expect(mails()).toBe(1);

    // Une minute plus tard, le renvoi part ; jusqu'à 5 liens par jour, inscription comprise.
    for (let sent = 2; sent <= 5; sent += 1) {
      await ageTokens();
      expect((await agent.post('/api/auth/resend-verification').send({ email })).status).toBe(202);
      expect(mails()).toBe(sent);
    }
    await ageTokens();
    const daily = await agent.post('/api/auth/resend-verification').send({ email });
    expect(daily.status).toBe(429);
    expect(daily.body.error.message).toContain('aujourd’hui');
    expect((await request(app).post('/api/auth/resend-verification').send({ email })).status).toBe(202);
    expect(mails()).toBe(5);
  });
});
