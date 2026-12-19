import Stripe from 'stripe';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Garantie « satisfait ou remboursé » (décision n° 33) : remboursement sur simple demande pendant 7 jours, pass
// individuels seulement, une fois par compte, accès retiré tout de suite, aucun double traitement avec la notification
// charge.refunded de Stripe. La configuration est lue au chargement : on la fixe avant d'importer l'application.
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_signature_des_notifications';
delete process.env.STRIPE_SECRET_KEY;

// Client Stripe simulé : seuls les remboursements sont appelés. Le paiement reste en mode simulation (pas de clé).
const { refundsCreate } = vi.hoisted(() => ({ refundsCreate: vi.fn() }));
vi.mock('../../src/premium/stripe.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/premium/stripe.js')>();
  return { ...actual, stripe: { refunds: { create: refundsCreate } } };
});

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { testSignature } = await import('../../src/premium/stripe.js');
const { outbox } = await import('../../src/mail/mailer.js');
const { createUser, deleteUsers, loginAs } = await import('./helpers.js');

const app = createApp();
const created: string[] = [];
const orderIds: string[] = [];
const PLAN_CODE = 'pass-garantie-test';
const PACK_CODE = 'pack-garantie-test';
const DAY_MS = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  await prisma.plan.upsert({
    where: { code: PLAN_CODE },
    create: { code: PLAN_CODE, name: 'Pass de test (garantie)', description: 'Test', priceCents: 1400, durationDays: 90, active: false },
    update: {},
  });
  await prisma.plan.upsert({
    where: { code: PACK_CODE },
    create: {
      code: PACK_CODE,
      name: 'Pack de test (garantie)',
      description: 'Test',
      priceCents: 20000,
      durationDays: 180,
      active: false,
      audience: 'ORGANIZATION',
      seats: 25,
      activationDays: 365,
    },
    update: {},
  });
});

beforeEach(() => {
  refundsCreate.mockReset();
});

afterAll(async () => {
  await prisma.paymentEvent.deleteMany({ where: { OR: orderIds.map((id) => ({ id: { endsWith: id } })) } });
  await prisma.auditLog.deleteMany({ where: { entity: 'order', entityId: { in: orderIds } } });
  await deleteUsers(created);
  await prisma.plan.deleteMany({ where: { code: { in: [PLAN_CODE, PACK_CODE] } } });
  await prisma.$disconnect();
});

async function newLearner() {
  const user = await createUser();
  created.push(user.id);
  return { user, agent: await loginAs(app, user.email) };
}

/** Pass acheté et payé (paiement simulé). */
async function buyPass(agent: request.Agent) {
  // L'offre de test est inactive : on l'active le temps de la commande, sans toucher aux vraies offres.
  await prisma.plan.update({ where: { code: PLAN_CODE }, data: { active: true } });
  let checkout;
  try {
    checkout = await agent.post('/api/checkout').send({ planCode: PLAN_CODE, salesTermsAccepted: true, waiverAccepted: true });
  } finally {
    await prisma.plan.update({ where: { code: PLAN_CODE }, data: { active: false } });
  }
  expect(checkout.status).toBe(201);
  const orderId = checkout.body.orderId as string;
  orderIds.push(orderId);
  expect((await agent.post('/api/checkout/simulate').send({ orderId, outcome: 'paid' })).status).toBe(200);
  return orderId;
}

/** Commande payée comme avec Stripe : le paiement porte un identifiant chez le prestataire. */
async function asStripeOrder(orderId: string) {
  const paymentIntent = `pi_garantie_${orderId}`;
  await prisma.order.update({ where: { id: orderId }, data: { provider: 'stripe', providerPaymentId: paymentIntent } });
  return paymentIntent;
}

const refund = (agent: request.Agent, orderId: string) => agent.post(`/api/account/orders/${orderId}/refund`);
const premiumActive = async (agent: request.Agent) => (await agent.get('/api/auth/me')).body.user.premium.active as boolean;
const accountOrder = async (agent: request.Agent, orderId: string) =>
  ((await agent.get('/api/account')).body.orders as { id: string; refundableUntil: string | null; refundBlockedReason: string | null }[]).find(
    (order) => order.id === orderId,
  );

const send = (payload: object) => {
  const body = JSON.stringify(payload);
  return request(app)
    .post('/api/payments/stripe/webhook')
    .set('Content-Type', 'application/json')
    .set('stripe-signature', testSignature(body, process.env.STRIPE_WEBHOOK_SECRET!))
    .send(body);
};

const chargeRefunded = (orderId: string, paymentIntent: string, suffix = 'total') => ({
  id: `evt_garantie_${suffix}_${orderId}`,
  object: 'event',
  type: 'charge.refunded',
  data: { object: { id: `ch_${suffix}`, payment_intent: paymentIntent, refunded: true, amount_refunded: 1400 } },
});

describe('garantie « satisfait ou remboursé »', () => {
  it('rembourse sur simple demande (simulation) et retire l’accès tout de suite', async () => {
    const { user, agent } = await newLearner();
    const orderId = await buyPass(agent);
    expect(await premiumActive(agent)).toBe(true);

    // La commande annonce sa date limite : 7 jours après le paiement. L'email d'achat la rappelle.
    const paid = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    const before = await accountOrder(agent, orderId);
    expect(before).toMatchObject({ refundBlockedReason: null, refundableUntil: new Date(paid.paidAt!.getTime() + 7 * DAY_MS).toISOString() });
    expect((await agent.get('/api/account')).body.guarantee).toEqual({ days: 7, available: true });
    expect(outbox.findLast((mail) => mail.to === user.email)?.text).toContain('Garantie Repère');

    const res = await refund(agent, orderId);
    expect(res.status).toBe(200);
    expect(res.body.amount).toMatch(/^14,00\s€$/);
    expect(refundsCreate).not.toHaveBeenCalled();

    // Accès retiré dès la demande, sans attendre la fin des 7 jours.
    expect(await premiumActive(agent)).toBe(false);
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { entitlement: true } });
    expect(order.status).toBe('REFUNDED');
    expect(order.refundedAt).not.toBeNull();
    expect(order.entitlement?.revokedAt).not.toBeNull();

    // Journal, email, reçu et compte à jour.
    expect(await prisma.auditLog.count({ where: { action: 'order.guarantee_refund', entityId: orderId, actorId: user.id } })).toBe(1);
    const mail = outbox.findLast((entry) => entry.to === user.email);
    expect(mail?.subject).toBe('Votre remboursement est en cours');
    expect(mail?.text).toMatch(/14,00\s€/);
    expect(mail?.text).toContain('5 à 10 jours ouvrés');
    expect((await agent.get(`/api/account/orders/${orderId}`)).body).toMatchObject({ status: 'REFUNDED', refundableUntil: null, refundBlockedReason: 'refunded' });
    expect((await agent.get('/api/account/guarantee')).body).toEqual({ days: 7, available: false });

    // Une commande déjà remboursée ne l'est pas deux fois.
    const again = await refund(agent, orderId);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('not_refundable');
  });

  it('refuse après 7 jours', async () => {
    const { agent } = await newLearner();
    const orderId = await buyPass(agent);
    await prisma.order.update({ where: { id: orderId }, data: { paidAt: new Date(Date.now() - 7 * DAY_MS - 60_000) } });

    expect(await accountOrder(agent, orderId)).toMatchObject({ refundableUntil: null, refundBlockedReason: 'window_closed' });
    const res = await refund(agent, orderId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('refund_window_closed');
    expect(await premiumActive(agent)).toBe(true);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAID');
  });

  it('refuse un pack de places de structure', async () => {
    const { user, agent } = await newLearner();
    const pack = await prisma.plan.findUniqueOrThrow({ where: { code: PACK_CODE } });
    const order = await prisma.order.create({
      data: { userId: user.id, planId: pack.id, amountCents: pack.priceCents, currency: 'EUR', provider: 'simulation', status: 'PAID', paidAt: new Date() },
    });
    orderIds.push(order.id);

    expect(await accountOrder(agent, order.id)).toMatchObject({ refundableUntil: null, refundBlockedReason: 'pack' });
    const res = await refund(agent, order.id);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_refundable');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('PAID');
  });

  it('refuse une deuxième garantie sur le même compte', async () => {
    const { user, agent } = await newLearner();
    const first = await buyPass(agent);
    expect((await refund(agent, first)).status).toBe(200);

    // Nouvel achat : la garantie n'est plus annoncée, ni dans l'email, ni dans la commande.
    const second = await buyPass(agent);
    expect(outbox.findLast((mail) => mail.to === user.email)?.text).not.toContain('Garantie Repère');
    expect(await accountOrder(agent, second)).toMatchObject({ refundableUntil: null, refundBlockedReason: 'guarantee_already_used' });

    const res = await refund(agent, second);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('guarantee_already_used');
    expect(await premiumActive(agent)).toBe(true);
  });

  it('ne rembourse qu’une commande quand deux demandes partent en même temps', async () => {
    const { agent } = await newLearner();
    const first = await buyPass(agent);
    const second = await buyPass(agent);

    const results = await Promise.all([refund(agent, first), refund(agent, second)]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 409]);
    expect(results.find((res) => res.status === 409)?.body.error.code).toBe('guarantee_already_used');
    expect(await prisma.order.count({ where: { id: { in: [first, second] }, status: 'REFUNDED' } })).toBe(1);
    // L'autre pass reste ouvert.
    expect(await premiumActive(agent)).toBe(true);
  });

  it('refuse la commande de quelqu’un d’autre', async () => {
    const { agent } = await newLearner();
    const orderId = await buyPass(agent);
    const { agent: other } = await newLearner();

    expect((await refund(other, orderId)).status).toBe(404);
    expect((await request(app).post(`/api/account/orders/${orderId}/refund`)).status).toBe(401);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAID');
    expect(await premiumActive(agent)).toBe(true);
  });
});

describe('garantie et Stripe', () => {
  it('rembourse chez Stripe, puis ignore la notification charge.refunded qui suit', async () => {
    const { user, agent } = await newLearner();
    const orderId = await buyPass(agent);
    const paymentIntent = await asStripeOrder(orderId);
    refundsCreate.mockResolvedValueOnce({ id: 're_test_garantie', amount: 1400 });

    expect((await refund(agent, orderId)).status).toBe(200);
    // Remboursement total du paiement, avec la même clé que le back-office : Stripe ne rembourse jamais deux fois.
    expect(refundsCreate).toHaveBeenCalledTimes(1);
    expect(refundsCreate).toHaveBeenCalledWith(
      expect.objectContaining({ payment_intent: paymentIntent }),
      expect.objectContaining({ idempotencyKey: `refund-${orderId}` }),
    );
    expect(refundsCreate.mock.calls[0]![0]).not.toHaveProperty('amount');
    const afterRequest = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { entitlement: true } });

    // La notification de Stripe arrive ensuite, éventuellement deux fois, suivie d'un litige : rien ne change.
    expect((await send(chargeRefunded(orderId, paymentIntent))).status).toBe(200);
    expect((await send(chargeRefunded(orderId, paymentIntent))).status).toBe(200);
    expect(
      (
        await send({
          id: `evt_garantie_litige_${orderId}`,
          object: 'event',
          type: 'charge.dispute.created',
          data: { object: { id: 'dp_garantie', payment_intent: paymentIntent, reason: 'fraudulent' } },
        })
      ).status,
    ).toBe(200);

    const afterWebhook = await prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { entitlement: true } });
    expect(afterWebhook.status).toBe('REFUNDED');
    expect(afterWebhook.refundedAt).toEqual(afterRequest.refundedAt);
    expect(afterWebhook.entitlement?.revokedAt).toEqual(afterRequest.entitlement?.revokedAt);
    expect(await prisma.auditLog.count({ where: { entity: 'order', entityId: orderId, action: { in: ['order.refund', 'order.dispute', 'order.partial_refund'] } } })).toBe(0);
    expect(await prisma.auditLog.count({ where: { action: 'order.guarantee_refund', entityId: orderId } })).toBe(1);
    expect(outbox.filter((mail) => mail.to === user.email && mail.subject === 'Votre remboursement est en cours')).toHaveLength(1);
  });

  it('ne rembourse pas une seconde fois une commande déjà remboursée par Stripe', async () => {
    const { agent } = await newLearner();
    const orderId = await buyPass(agent);
    const paymentIntent = await asStripeOrder(orderId);
    // Remboursé depuis le tableau de bord Stripe : la notification arrive avant la demande.
    expect((await send(chargeRefunded(orderId, paymentIntent, 'tableau'))).status).toBe(200);

    const res = await refund(agent, orderId);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_refundable');
    expect(refundsCreate).not.toHaveBeenCalled();
    expect(await prisma.auditLog.count({ where: { entity: 'order', entityId: orderId, action: { in: ['order.refund', 'order.guarantee_refund'] } } })).toBe(1);
  });

  it('garde l’accès si Stripe refuse le remboursement, et accepte une nouvelle demande', async () => {
    const { agent } = await newLearner();
    const orderId = await buyPass(agent);
    await asStripeOrder(orderId);
    refundsCreate.mockRejectedValueOnce(new Stripe.errors.StripeAPIError({ message: 'Erreur de test' }));

    const failed = await refund(agent, orderId);
    expect(failed.status).toBe(502);
    expect(failed.body.error.code).toBe('refund_failed');
    expect(await premiumActive(agent)).toBe(true);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('PAID');
    expect(await prisma.auditLog.count({ where: { action: 'order.guarantee_refund', entityId: orderId } })).toBe(0);

    // Déjà remboursé chez Stripe (par exemple depuis le tableau de bord) : la demande aboutit quand même.
    refundsCreate.mockRejectedValueOnce(
      new Stripe.errors.StripeInvalidRequestError({ type: 'invalid_request_error', code: 'charge_already_refunded', message: 'Déjà remboursé' }),
    );
    expect((await refund(agent, orderId)).status).toBe(200);
    expect(await premiumActive(agent)).toBe(false);
  });
});
