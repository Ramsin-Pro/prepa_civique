import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db.js';
import { HttpError } from '../../src/http/errors.js';
import { outbox } from '../../src/mail/mailer.js';
import { runNotifications } from '../../src/maintenance/notifications.js';
import { RETENTION, runRetention } from '../../src/maintenance/retention.js';
import { startCheckout } from '../../src/premium/checkout.js';
import { fulfillOrder } from '../../src/premium/fulfillment.js';
import { openStripeCheckout, refundStripePayment } from '../../src/premium/stripe.js';
import { PASSWORD, createTestPath, createUser, deleteTestPath, deleteUsers, loginAs, newVisitor } from './helpers.js';

// Audit de sécurité et de robustesse de l'API (21/11/2026) : courses entre requêtes simultanées, emails envoyés en
// rafale à une adresse, tâches de maintenance lancées deux fois, comptes jamais confirmés effacés avec leur progression,
// pannes de Stripe.

const app = createApp();
const DAY_MS = 24 * 60 * 60 * 1000;
// Code propre à ce lancement : d'autres lancements de la suite peuvent tourner en même temps sur la même base de test.
const PLAN_CODE = `pass-audit-${randomUUID().slice(0, 8)}`;
const created: string[] = [];
const createdEmails: string[] = [];
let fixture: Awaited<ReturnType<typeof createTestPath>>;
let planId: number;

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 3, situations: 1 });
  const plan = await prisma.plan.upsert({
    where: { code: PLAN_CODE },
    create: { code: PLAN_CODE, name: 'Pass de test (audit)', description: 'Test', priceCents: 1400, durationDays: 30, active: false },
    update: {},
  });
  planId = plan.id;
});

afterAll(async () => {
  const byEmail = await prisma.user.findMany({ where: { email: { in: createdEmails } }, select: { id: true } });
  await deleteUsers([...created, ...byEmail.map((user) => user.id)]);
  await prisma.examAttempt.deleteMany({ where: { template: { pathId: fixture.path.id } } });
  await deleteTestPath(fixture);
  await prisma.plan.deleteMany({ where: { code: PLAN_CODE } });
  await prisma.$disconnect();
});

const newEmail = () => {
  const email = `audit-${randomUUID().slice(0, 12)}@exemple.test`;
  createdEmails.push(email);
  return email;
};

const mailsTo = (to: string, subject: string) => outbox.filter((mail) => mail.to === to && mail.subject === subject).length;

async function newUser(options: { verified?: boolean } = {}) {
  const user = await createUser('LEARNER', options);
  created.push(user.id);
  return user;
}

const cookieOf = (res: request.Response, name: string) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((cookie) => cookie.startsWith(`${name}=`));

describe('inscription et emails', () => {
  // Plusieurs empreintes de mot de passe (scrypt) : plus lent quand toute la suite tourne en parallèle.
  it('deux inscriptions simultanées de la même adresse : un compte, aucune erreur 500', { timeout: 30_000 }, async () => {
    const email = newEmail();
    const body = { email, password: PASSWORD, acceptTerms: true };
    const responses = await Promise.all([request(app).post('/api/auth/register').send(body), request(app).post('/api/auth/register').send(body)]);
    expect(responses.map((res) => res.status).sort()).toEqual([201, 202]);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  // Plusieurs empreintes de mot de passe (scrypt) : plus lent quand toute la suite tourne en parallèle.
  it('limite les emails « vous avez déjà un compte » envoyés à une même adresse', { timeout: 30_000 }, async () => {
    const user = await newUser();
    for (let i = 0; i < 4; i++) {
      expect((await request(app).post('/api/auth/register').send({ email: user.email, password: PASSWORD, acceptTerms: true })).status).toBe(202);
    }
    expect(mailsTo(user.email, 'Vous avez déjà un compte')).toBe(3);
  });

  it('limite les emails « mot de passe oublié » d’un compte, sans changer la réponse', async () => {
    const user = await newUser();
    for (let i = 0; i < 5; i++) expect((await request(app).post('/api/auth/forgot-password').send({ email: user.email })).status).toBe(202);
    expect(mailsTo(user.email, 'Changer votre mot de passe')).toBe(3);
  });

  // Plusieurs empreintes de mot de passe (scrypt) : plus lent quand toute la suite tourne en parallèle.
  it('limite les demandes de changement d’adresse d’un compte (emails vers des adresses choisies)', { timeout: 30_000 }, async () => {
    const user = await newUser();
    const agent = await loginAs(app, user.email);
    const targets = Array.from({ length: 4 }, () => newEmail());
    for (const target of targets) expect((await agent.post('/api/auth/change-email').send({ newEmail: target, password: PASSWORD })).status).toBe(202);
    expect(targets.filter((target) => mailsTo(target, 'Confirmez votre nouvelle adresse email') === 1)).toHaveLength(3);
    // La dernière demande acceptée reste valable : une demande refusée par la limite n'annule rien.
    expect(await prisma.emailToken.count({ where: { userId: user.id, purpose: 'CHANGE_EMAIL', usedAt: null } })).toBe(1);
  });
});

describe('connexions simultanées et progression de l’essai', () => {
  it('rattache l’essai une seule fois : même cookie « essai », une seule trace d’examen par examen', async () => {
    const user = await newUser();
    const visitor = newVisitor();
    const template = await prisma.examTemplate.create({
      data: { pathId: fixture.path.id, version: 1, knowledgeCount: 1, situationCount: 0, durationSeconds: 600, passThreshold: 1 },
    });
    const now = new Date();
    await prisma.visitorQuestionState.createMany({
      data: fixture.questions.slice(0, 2).map((question) => ({
        learnerKey: visitor.learnerKey,
        questionId: question.id,
        box: 1,
        attempts: 1,
        correctCount: 1,
        lastCorrect: true,
        lastAnsweredAt: now,
        dueAt: now,
      })),
    });
    const attempt = await prisma.examAttempt.create({
      data: {
        templateId: template.id,
        learnerKey: visitor.learnerKey,
        expiresAt: new Date(now.getTime() + 600_000),
        items: { create: { questionId: fixture.questions[0]!.id, position: 0, answerOrder: [] } },
      },
    });

    const login = () => request(app).post('/api/auth/login').set('Cookie', visitor.cookie).send({ email: user.email, password: PASSWORD });
    const [first, second] = await Promise.all([login(), login()]);
    expect([first.status, second.status]).toEqual([200, 200]);
    // Chaque réponse qui pose le cookie pose la même valeur : les questions ne sont pas comptées deux fois.
    const values = [cookieOf(first, 'essai'), cookieOf(second, 'essai')].filter(Boolean).map((cookie) => cookie!.split(';')[0]);
    expect(values.length).toBeGreaterThan(0);
    expect(new Set(values)).toEqual(new Set(['essai=2']));

    expect(await prisma.visitorQuestionState.count({ where: { learnerKey: `user:${user.id}` } })).toBe(2);
    expect((await prisma.examAttempt.findUniqueOrThrow({ where: { id: attempt.id } })).learnerKey).toBe(`user:${user.id}`);
    // Une seule trace pour le visiteur : son examen gratuit compte une fois, pas deux.
    expect(await prisma.examAttempt.count({ where: { learnerKey: visitor.learnerKey } })).toBe(1);
    await prisma.examAttempt.deleteMany({ where: { learnerKey: visitor.learnerKey } });
  });
});

describe('accès Premium', () => {
  async function pendingOrder(userId: string) {
    return prisma.order.create({ data: { userId, planId, amountCents: 1400, currency: 'EUR', provider: 'simulation' } });
  }

  it('deux pass du même compte confirmés au même instant s’ajoutent l’un à l’autre', async () => {
    const user = await newUser();
    const [a, b] = [await pendingOrder(user.id), await pendingOrder(user.id)];
    const before = Date.now();
    expect(await Promise.all([fulfillOrder(a.id, 'pi_a'), fulfillOrder(b.id, 'pi_b')])).toEqual([true, true]);
    const ends = (await prisma.entitlement.findMany({ where: { userId: user.id }, orderBy: { expiresAt: 'asc' } })).map((entry) => entry.expiresAt.getTime());
    expect(ends).toHaveLength(2);
    // Le second s'ajoute à la fin du premier : 60 jours en tout, pas deux fois les mêmes 30 jours.
    expect(ends[1]! - before).toBeGreaterThanOrEqual(60 * DAY_MS - 5_000);
  });

  it('un geste commercial s’ajoute à la fin du pass en cours', async () => {
    const user = await newUser();
    await fulfillOrder((await pendingOrder(user.id)).id, 'pi_c');
    const admin = await createUser('SUPER_ADMIN');
    created.push(admin.id);
    const agent = await loginAs(app, admin.email);
    const grants = await Promise.all([
      agent.post(`/api/admin/users/${user.id}/grant`).send({ days: 10, reason: 'Geste commercial de test' }),
      agent.post(`/api/admin/users/${user.id}/grant`).send({ days: 10, reason: 'Geste commercial de test' }),
    ]);
    expect(grants.map((res) => res.status)).toEqual([201, 201]);
    const latest = await prisma.entitlement.findFirstOrThrow({ where: { userId: user.id }, orderBy: { expiresAt: 'desc' } });
    expect(latest.expiresAt.getTime() - Date.now()).toBeGreaterThanOrEqual(50 * DAY_MS - 5_000);
  });
});

describe('Stripe ne répond pas ou a déjà remboursé', () => {
  it('clôt la commande et répond 503 si la session de paiement ne peut pas être créée', async () => {
    const user = await newUser();
    const order = await prisma.order.create({ data: { userId: user.id, planId, amountCents: 1400, currency: 'EUR', provider: 'stripe' } });
    const failing = { checkout: { sessions: { create: vi.fn().mockRejectedValue(new Stripe.errors.StripeConnectionError({ message: 'coupé' })) } } };
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(openStripeCheckout(failing as unknown as Stripe, order.id, { mode: 'payment' })).rejects.toMatchObject({ status: 503 } satisfies Partial<HttpError>);
    error.mockRestore();
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('FAILED');
  });

  it('rembourse avec la même clé et les mêmes paramètres pour la garantie et le back-office', async () => {
    const create = vi.fn().mockResolvedValue({ id: 're_test', amount: 1400 });
    const client = { refunds: { create } } as unknown as Stripe;
    const order = { id: randomUUID(), providerPaymentId: 'pi_test' };
    expect(await refundStripePayment(client, order, { timeout: 10_000, maxNetworkRetries: 1 })).toEqual({ id: 're_test', amount: 1400 });
    await refundStripePayment(client, order);
    expect(create.mock.calls[0]![0]).toEqual(create.mock.calls[1]![0]);
    expect(create.mock.calls.map((call) => call[1].idempotencyKey)).toEqual([`refund-${order.id}`, `refund-${order.id}`]);

    create.mockRejectedValueOnce(
      new Stripe.errors.StripeInvalidRequestError({ type: 'invalid_request_error', code: 'charge_already_refunded', message: 'Déjà remboursé' }),
    );
    expect(await refundStripePayment(client, order)).toBeNull();
  });
});

describe('paiement repris après une réponse perdue', () => {
  /** Commande d'un pass par le site ; l'offre de test est activée le temps de la requête seulement. */
  async function checkout(agent: request.Agent) {
    await prisma.plan.update({ where: { code: PLAN_CODE }, data: { active: true } });
    try {
      return await agent.post('/api/checkout').send({ planCode: PLAN_CODE, salesTermsAccepted: true, waiverAccepted: true });
    } finally {
      await prisma.plan.update({ where: { code: PLAN_CODE }, data: { active: false } });
    }
  }

  it('reprend la commande en attente au lieu d’en créer une seconde', async () => {
    const user = await newUser();
    const agent = await loginAs(app, user.email);
    const first = await checkout(agent);
    const retry = await checkout(agent);
    expect([first.status, retry.status]).toEqual([201, 201]);
    expect(retry.body).toEqual(first.body);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);

    // Commande close (paiement échoué) : la tentative suivante crée bien une nouvelle commande.
    await agent.post('/api/checkout/simulate').send({ orderId: first.body.orderId, outcome: 'failed' });
    const again = await checkout(agent);
    expect(again.body.orderId).not.toBe(first.body.orderId);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(2);
  });

  it('réutilise la session Stripe encore ouverte, recrée après expiration, renvoie à la confirmation si elle est payée', async () => {
    const user = await newUser();
    const create = vi.fn().mockResolvedValue({ id: `cs_test_${randomUUID()}`, url: 'https://checkout.stripe.test/ouverte' });
    const retrieve = vi.fn().mockResolvedValue({ status: 'open', url: 'https://checkout.stripe.test/ouverte' });
    const client = { checkout: { sessions: { create, retrieve } } } as unknown as Stripe;
    const data = { userId: user.id, planId, amountCents: 1400, currency: 'EUR', waiverAccepted: true };
    const params = (orderId: string) => ({ mode: 'payment' as const, client_reference_id: orderId });

    const first = await startCheckout(data, client, params);
    const retry = await startCheckout(data, client, params);
    expect(retry).toEqual({ ...first, reused: true });
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![1]).toEqual({ idempotencyKey: `checkout-${first.orderId}` });

    retrieve.mockResolvedValueOnce({ status: 'complete', url: null });
    expect((await startCheckout(data, client, params)).url.endsWith(`/paiement/confirmation?commande=${first.orderId}`)).toBe(true);

    retrieve.mockResolvedValueOnce({ status: 'expired', url: null });
    create.mockResolvedValueOnce({ id: `cs_test_${randomUUID()}`, url: 'https://checkout.stripe.test/nouvelle' });
    const renewed = await startCheckout(data, client, params);
    expect(renewed.orderId).not.toBe(first.orderId);
    expect(renewed.url).toBe('https://checkout.stripe.test/nouvelle');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: first.orderId } })).status).toBe('EXPIRED');
  });
});

describe('maintenance', () => {
  it('deux passages simultanés n’envoient qu’une fois l’avis de fin d’accès', async () => {
    const user = await newUser();
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 3 * DAY_MS) } });
    await Promise.all([runNotifications(), runNotifications()]);
    expect(mailsTo(user.email, 'Votre accès Premium se termine bientôt')).toBe(1);
  });

  it('efface un compte jamais confirmé avec sa progression, ses favoris et ses examens', async () => {
    const stale = await createUser('LEARNER', { verified: false });
    const learnerKey = `user:${stale.id}`;
    const old = new Date(Date.now() - (RETENTION.unverifiedAccountDays + 1) * DAY_MS);
    await prisma.user.update({ where: { id: stale.id }, data: { createdAt: old } });
    await prisma.visitorQuestionState.create({
      data: { learnerKey, questionId: fixture.questions[0]!.id, box: 1, attempts: 1, correctCount: 0, lastCorrect: false, lastAnsweredAt: old, dueAt: old },
    });
    await prisma.visitorFavorite.create({ data: { learnerKey, questionId: fixture.questions[1]!.id } });

    await runRetention();

    expect(await prisma.user.count({ where: { id: stale.id } })).toBe(0);
    expect(await prisma.visitorQuestionState.count({ where: { learnerKey } })).toBe(0);
    expect(await prisma.visitorFavorite.count({ where: { learnerKey } })).toBe(0);
  });

  it('ne bloque pas la tâche pour un compte non confirmé qui gère une structure', async () => {
    const owner = await createUser('LEARNER', { verified: false });
    created.push(owner.id);
    await prisma.user.update({ where: { id: owner.id }, data: { createdAt: new Date(Date.now() - (RETENTION.unverifiedAccountDays + 1) * DAY_MS) } });
    await prisma.organization.create({ data: { name: 'Structure de test', kind: 'association', contactName: 'Test', ownerId: owner.id, inviteCode: `T${randomUUID().slice(0, 7)}` } });
    await expect(runRetention()).resolves.toBeDefined();
    expect(await prisma.user.count({ where: { id: owner.id } })).toBe(1);
  });
});

describe('journal d’audit', () => {
  it('garde au-delà d’un an les entrées dont dépendent le chargement des contenus et la relecture', async () => {
    const entityId = `audit-${randomUUID()}`;
    const old = new Date(Date.now() - (RETENTION.auditDays + 30) * DAY_MS);
    const actions = ['sheet.edit', 'page.edit', 'sheet.complete', 'question.complete', 'user.disable'];
    await prisma.auditLog.createMany({ data: actions.map((action) => ({ action, entity: 'test', entityId, createdAt: old })) });

    await runRetention();

    const kept = await prisma.auditLog.findMany({ where: { entityId }, select: { action: true } });
    expect(kept.map((entry) => entry.action).sort()).toEqual(['page.edit', 'question.complete', 'sheet.complete', 'sheet.edit']);
    await prisma.auditLog.deleteMany({ where: { entityId } });
  });
});

describe('suppression du compte', () => {
  it('fonctionne pour le coordinateur d’une structure jamais ouverte (créée par l’équipe, sans pack)', async () => {
    const owner = await newUser();
    await prisma.organization.create({ data: { name: 'Structure en attente', kind: 'association', contactName: 'Test', ownerId: owner.id, inviteCode: `P${randomUUID().slice(0, 7)}` } });
    const agent = await loginAs(app, owner.email);
    expect((await agent.delete('/api/account').send({ password: PASSWORD })).status).toBe(204);
    expect(await prisma.user.count({ where: { id: owner.id } })).toBe(0);
    expect(await prisma.organization.count({ where: { ownerId: owner.id } })).toBe(0);
  });
});

describe('taille des corps JSON', () => {
  const body = { texte: 'é'.repeat(100_000) }; // environ 200 ko en UTF-8

  it('accepte jusqu’à 1 Mo dans le back-office, et garde 100 ko ailleurs', async () => {
    // Back-office : le corps est lu, puis la route refuse faute de session (401), pas faute de place (413).
    expect((await request(app).post('/api/admin/pages').send(body)).status).toBe(401);
    expect((await request(app).post('/api/admin/pages').send({ texte: 'é'.repeat(600_000) })).status).toBe(413);
    const elsewhere = await request(app).post('/api/auth/login').send(body);
    expect(elsewhere.status).toBe(413);
    expect(elsewhere.body.error.code).toBe('invalid_request');
  });
});

describe('cache', () => {
  it('chaque réponse de /api interdit le cache, erreurs comprises', async () => {
    for (const path of ['/api/plans', '/api/auth/me', '/api/adresse-inconnue']) {
      expect((await request(app).get(path)).headers['cache-control']).toBe('no-store');
    }
  });
});

describe('entrées invalides', () => {
  it('répond 400, pas 500, à un identifiant trop grand', async () => {
    const user = await newUser();
    const agent = await loginAs(app, user.email);
    const res = await agent.patch('/api/account/memberships/99999999999').send({ shareProgress: true });
    expect(res.status).toBe(400);
  });

  it('refuse un saut de ligne dans le nom d’une structure', async () => {
    const res = await request(app).post('/api/organizations/requests').send({
      organizationName: 'Asso\nBcc: autre@exemple.test',
      kind: 'association',
      contactName: 'Test',
      email: newEmail(),
      seats: 3,
      wish: 'devis',
    });
    expect(res.status).toBe(400);
  });
});
