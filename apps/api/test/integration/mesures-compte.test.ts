import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { dailyFingerprint } from '../../src/audit.js';
import { issueToken } from '../../src/auth/tokens.js';
import { prisma } from '../../src/db.js';
import { PASSWORD, createTestPath, createUser, deleteTestPath, deleteUsers, lastToken, loginAs } from './helpers.js';

// Entonnoir du compte (audit conversion du 21/11/2026, P1-5) : invitation à créer un compte vue et cliquée, formulaire
// d'inscription affiché, essai sans compte commencé, adresse confirmée, et leur lecture dans les statistiques.

const app = createApp();
const created: string[] = [];
let fixture: Awaited<ReturnType<typeof createTestPath>>;

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 1, situations: 0 });
});

afterAll(async () => {
  const users = await prisma.user.findMany({ where: { email: { endsWith: '@mesures.test' } }, select: { id: true } });
  await deleteUsers([...created, ...users.map((user) => user.id)]);
  await prisma.analyticsEvent.deleteMany({ where: { pathCode: fixture.path.code } });
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

/** Événements du parcours de test (isolés des autres fichiers de tests lancés en même temps). */
const countEvents = (type: string, place?: string | null) =>
  prisma.analyticsEvent.count({ where: { type, pathCode: fixture.path.code, ...(place === undefined ? {} : { place }) } });

/** Événements d'un compte précis aujourd'hui, retrouvés par son empreinte du jour. */
const today = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};
const countForUser = (type: string, userId: string) =>
  prisma.analyticsEvent.count({ where: { type, learnerKey: dailyFingerprint(`user:${userId}`, today()) } });

describe('mesures envoyées par le site', () => {
  it('enregistre l’invitation vue et cliquée avec son lieu, et le formulaire d’inscription affiché', async () => {
    const visitor = request.agent(app);
    const path = fixture.path.slug;
    for (const place of ['trial', 'exam', 'listen']) {
      expect((await visitor.post('/api/analytics/event').send({ event: 'account_wall_view', place, path })).status).toBe(204);
    }
    expect((await visitor.post('/api/analytics/event').send({ event: 'account_wall_click', place: 'trial', path })).status).toBe(204);
    expect((await visitor.post('/api/analytics/event').send({ event: 'signup_start', path })).status).toBe(204);

    for (const place of ['trial', 'exam', 'listen']) expect(await countEvents('account_wall_view', place)).toBe(1);
    expect(await countEvents('account_wall_click', 'trial')).toBe(1);
    expect(await countEvents('signup_start', null)).toBe(1);
  });

  it('refuse un événement ou un lieu inconnu', async () => {
    const path = fixture.path.slug;
    const refused = [
      { event: 'account_wall_view', place: 'ailleurs', path },
      { event: 'account_wall_click', path },
      { event: 'inconnu', place: 'trial', path },
      { event: 'signup', path },
      { place: 'trial', path },
    ];
    for (const body of refused) {
      expect((await request(app).post('/api/analytics/event').send(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await countEvents('account_wall_view', 'ailleurs')).toBe(0);
    expect(await countEvents('signup')).toBe(0);
  });

  it('compte l’essai sans compte à part : une série commencée par un visiteur, pas par un compte', async () => {
    const path = fixture.path.slug;
    await request(app).post('/api/analytics/series').send({ event: 'start', mode: 'topic', path });
    await request(app).post('/api/analytics/series').send({ event: 'first_answer', mode: 'topic', path });
    expect(await countEvents('trial_start', 'topic')).toBe(1);

    const user = await createUser();
    created.push(user.id);
    const learner = await loginAs(app, user.email);
    expect((await learner.post('/api/analytics/series').send({ event: 'start', mode: 'topic', path })).status).toBe(204);
    expect(await countEvents('series_start', 'topic')).toBe(2);
    expect(await countEvents('trial_start', 'topic')).toBe(1);
  });
});

describe('mesures enregistrées par le serveur', () => {
  it('compte l’inscription qui connecte tout de suite, puis la confirmation de l’email une seule fois', async () => {
    const agent = request.agent(app);
    const email = `${randomUUID().slice(0, 10)}@mesures.test`;
    const res = await agent.post('/api/auth/register').send({ email, password: PASSWORD, acceptTerms: true });
    expect(res.status).toBe(201);
    expect(res.body.status).toBe('signed_in');
    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
    expect(await countForUser('signup', user.id)).toBe(1);
    expect(await countForUser('email_confirmed', user.id)).toBe(0);

    // Un second lien, encore valable, ouvert après la confirmation : l'adresse l'est déjà, rien de plus n'est compté.
    const second = await issueToken(user.id, 'VERIFY_EMAIL', 60 * 60 * 1000);
    expect((await agent.post('/api/auth/verify-email').send({ token: lastToken(email) })).status).toBe(200);
    expect(await countForUser('email_confirmed', user.id)).toBe(1);
    expect((await agent.post('/api/auth/verify-email').send({ token: second })).status).toBe(200);
    expect(await countForUser('email_confirmed', user.id)).toBe(1);
  });
});

describe('statistiques du back-office', () => {
  it('renvoie l’entonnoir du compte, marche par marche, et l’invitation par lieu', async () => {
    const editor = await createUser('EDITOR');
    created.push(editor.id);
    const res = await (await loginAs(app, editor.email)).get('/api/admin/stats');
    expect(res.status).toBe(200);

    const funnel: { type: string; people: number; nextRate: number | null }[] = res.body.accountFunnel;
    expect(funnel.map((step) => step.type)).toEqual([
      'visit',
      'trial_start',
      'account_wall_view',
      'account_wall_click',
      'signup_start',
      'signup',
      'email_confirmed',
      'checkout_start',
      'purchase',
    ]);
    const step = (type: string) => funnel.find((entry) => entry.type === type)!;
    for (const type of ['trial_start', 'account_wall_view', 'account_wall_click', 'signup_start', 'signup', 'email_confirmed']) {
      expect(step(type).people, type).toBeGreaterThanOrEqual(1);
    }
    // Taux de passage vers la marche suivante ; aucun après la dernière.
    expect(step('account_wall_view').nextRate).toBeCloseTo(step('account_wall_click').people / step('account_wall_view').people);
    expect(step('purchase').nextRate).toBeNull();

    const places = new Map(res.body.accountWallByPlace.map((row: { place: string }) => [row.place, row]));
    for (const place of ['trial', 'exam', 'listen']) expect(places.get(place)).toMatchObject({ views: expect.any(Number) });
    expect((places.get('trial') as { clicks: number }).clicks).toBeGreaterThanOrEqual(1);
    for (const type of ['trial_start', 'account_wall_view', 'account_wall_click', 'signup_start', 'email_confirmed']) {
      expect(res.body.totals, type).toHaveProperty(type);
    }
  });
});
