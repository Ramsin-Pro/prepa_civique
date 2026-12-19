import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db.js';
import { createUser, deleteUsers, loginAs, newVisitor } from './helpers.js';

// Retour des visiteurs (brainstorm du 21/11/2026, section 9) : le navigateur envoie `return_day` avec la tranche de son
// retour (premier jour, jours 2 à 7, jours 8 à 30), et rien d'autre. Le back-office en fait la carte « Retour des
// visiteurs ». Seul ce fichier envoie cet événement : les comptes ci-dessous ne dépendent pas des autres tests.

const app = createApp();
const created: string[] = [];
let lastIdBefore = 0n;

beforeAll(async () => {
  lastIdBefore = (await prisma.analyticsEvent.aggregate({ _max: { id: true } }))._max.id ?? 0n;
});

afterAll(async () => {
  await deleteUsers(created);
  await prisma.analyticsEvent.deleteMany({ where: { type: 'return_day', id: { gt: lastIdBefore } } });
  await prisma.$disconnect();
});

const send = (body: object, cookie?: string) => {
  const req = request(app).post('/api/analytics/event');
  return (cookie ? req.set('Cookie', cookie) : req).send(body);
};

const ownEvents = () => prisma.analyticsEvent.findMany({ where: { type: 'return_day', id: { gt: lastIdBefore } }, orderBy: { id: 'asc' } });

describe('retour des visiteurs', () => {
  it('enregistre la tranche seule, sans empreinte ni parcours, même avec le cookie du visiteur', async () => {
    const before = (await ownEvents()).length;
    const visitor = newVisitor();
    for (const place of ['j1', 'j2-7', 'j8-30']) {
      expect((await send({ event: 'return_day', place }, visitor.cookie)).status).toBe(204);
    }
    const events = (await ownEvents()).slice(before);
    expect(events.map((event) => event.place)).toEqual(['j1', 'j2-7', 'j8-30']);
    for (const event of events) expect(event).toMatchObject({ learnerKey: null, pathCode: null, channel: null });
  });

  it('refuse une autre tranche, une tranche manquante ou toute donnée en plus', async () => {
    const before = (await ownEvents()).length;
    const refused = [
      { event: 'return_day' },
      { event: 'return_day', place: 'j31' },
      { event: 'return_day', place: 'trial' },
      { event: 'return_day', place: 'j1', path: 'csp' },
      { event: 'return_day', place: 'j1', premiere: '2026-11-01' },
    ];
    for (const body of refused) expect((await send(body)).status, JSON.stringify(body)).toBe(400);
    expect((await ownEvents()).length).toBe(before);
  });

  it('donne au back-office les visiteurs du jour 1, ceux revenus dans la semaine et ceux revenus dans le mois', async () => {
    const editor = await createUser('EDITOR');
    created.push(editor.id);
    const staff = await loginAs(app, editor.email);
    const initial = (await staff.get('/api/admin/stats')).body.returnVisitors as { firstDay: number; week: number; month: number };
    expect(initial).toEqual({ firstDay: expect.any(Number), week: expect.any(Number), month: expect.any(Number) });

    // Trois nouveaux appareils, deux revenus dans la semaine, un revenu dans le mois.
    for (const place of ['j1', 'j1', 'j1', 'j2-7', 'j2-7', 'j8-30']) expect((await send({ event: 'return_day', place })).status).toBe(204);

    const res = await staff.get('/api/admin/stats');
    expect(res.status).toBe(200);
    expect(res.body.returnVisitors).toEqual({ firstDay: initial.firstDay + 3, week: initial.week + 2, month: initial.month + 1 });
    expect(res.body.totals.return_day.events).toBeGreaterThanOrEqual(6);
  });
});
