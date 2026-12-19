import { Router } from 'express';
import { z } from 'zod';
import { toCsv } from '../../admin/csv.js';
import { prisma } from '../../db.js';
import { HttpError } from '../../http/errors.js';

// Statistiques (A08) : audience, entonnoir visite → entraînement → inscription → achat, entonnoir du compte (P1-5),
// retour des visiteurs, conversion par parcours et par canal, questions les plus difficiles. Sans traceur : compteurs internes uniquement.
export const adminStatsRouter = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
const EVENT_TYPES = [
  'visit',
  'training_answer',
  'exam_start',
  'exam_finish',
  'paywall_view',
  'premium_click',
  'signup',
  'checkout_start',
  'purchase',
  'series_start',
  'series_first_answer',
  'series_finish',
  'trial_start',
  'account_wall_view',
  'account_wall_click',
  'signup_start',
  'email_confirmed',
  'return_day',
] as const;

// Retour des visiteurs (brainstorm du 21/11/2026, section 9) : chaque appareil envoie une fois « j1 » (premier jour),
// puis une fois « j2-7 » s'il revient entre le 2e et le 7e jour, et une fois « j8-30 » entre le 8e et le 30e jour.
// Sans empreinte : un événement est un appareil, et les compter donne des visiteurs distincts par tranche.
const RETURN_DAY_PLACES = { j1: 'firstDay', 'j2-7': 'week', 'j8-30': 'month' } as const;

// Entonnoir du compte (audit conversion du 21/11/2026, P1-5), dans l'ordre du parcours : visite, essai sans compte,
// invitation à créer un compte vue puis cliquée, formulaire affiché, compte créé, adresse confirmée, paiement, achat.
const ACCOUNT_FUNNEL = [
  'visit',
  'trial_start',
  'account_wall_view',
  'account_wall_click',
  'signup_start',
  'signup',
  'email_confirmed',
  'checkout_start',
  'purchase',
] as const;
const ACCOUNT_WALL_EVENTS = ['account_wall_view', 'account_wall_click'];

/**
 * Personnes distinctes par jour, additionnées sur la période, par type (et par lieu pour l'invitation à créer un compte).
 * Un événement sans empreinte (visiteur qui n'a pas encore le cookie « visiteur ») compte pour une personne : sans cela,
 * la visite ou l'inscription d'un nouveau venu ne compterait pas du tout.
 */
async function accountFunnel(from: Date, to: Date) {
  const [steps, places] = await Promise.all([
    prisma.$queryRaw<{ type: string; people: bigint }[]>`
      SELECT type, SUM(people)::bigint AS people FROM (
        SELECT day, type, COUNT(DISTINCT learner_key) + COUNT(*) FILTER (WHERE learner_key IS NULL) AS people
        FROM analytics_events
        WHERE day >= ${from}::date AND day <= ${to}::date AND type = ANY(${[...ACCOUNT_FUNNEL]}::text[])
        GROUP BY day, type
      ) per_day
      GROUP BY type`,
    prisma.$queryRaw<{ type: string; place: string; people: bigint }[]>`
      SELECT type, place, SUM(people)::bigint AS people FROM (
        SELECT day, type, place, COUNT(DISTINCT learner_key) + COUNT(*) FILTER (WHERE learner_key IS NULL) AS people
        FROM analytics_events
        WHERE day >= ${from}::date AND day <= ${to}::date AND type = ANY(${ACCOUNT_WALL_EVENTS}::text[]) AND place IS NOT NULL
        GROUP BY day, type, place
      ) per_day
      GROUP BY type, place`,
  ]);

  const counts = new Map(steps.map((row) => [row.type, Number(row.people)]));
  const funnel = ACCOUNT_FUNNEL.map((type, index) => {
    const value = counts.get(type) ?? 0;
    const next = ACCOUNT_FUNNEL[index + 1];
    // Taux de passage vers la marche suivante (null pour la dernière, ou quand personne n'est arrivé à celle-ci).
    return { type, people: value, nextRate: next && value > 0 ? (counts.get(next) ?? 0) / value : null };
  });

  const byPlace = new Map<string, { views: number; clicks: number }>();
  for (const row of places) {
    const entry = byPlace.get(row.place) ?? { views: 0, clicks: 0 };
    if (row.type === 'account_wall_view') entry.views += Number(row.people);
    else entry.clicks += Number(row.people);
    byPlace.set(row.place, entry);
  }
  const wallByPlace = [...byPlace.entries()]
    .map(([place, entry]) => ({ place, ...entry, clickRate: entry.views > 0 ? entry.clicks / entry.views : null }))
    .sort((a, b) => b.views - a.views);

  return { funnel, wallByPlace };
}

const rangeQuery = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });

/** Période demandée (30 derniers jours par défaut), bornes incluses, au plus 2 ans. */
function range(query: z.infer<typeof rangeQuery>) {
  const to = query.to ? new Date(query.to) : new Date(new Date().toISOString().slice(0, 10));
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 29 * DAY_MS);
  if (from > to) throw new HttpError(400, 'invalid_range', 'La date de début doit précéder la date de fin.');
  if (to.getTime() - from.getTime() > 731 * DAY_MS) throw new HttpError(400, 'invalid_range', 'La période ne peut pas dépasser deux ans.');
  return { from, to, toExclusive: new Date(to.getTime() + DAY_MS) };
}

type DailyRow = { day: Date; type: string; events: bigint; learners: bigint };

/** Par jour et par type : nombre d'événements et nombre de personnes distinctes ce jour-là. */
async function daily(from: Date, to: Date) {
  const rows = await prisma.$queryRaw<DailyRow[]>`
    SELECT day, type, COUNT(*) AS events, COUNT(DISTINCT learner_key) AS learners
    FROM analytics_events
    WHERE day >= ${from}::date AND day <= ${to}::date
    GROUP BY day, type
    ORDER BY day`;
  return rows.map((row) => ({ day: row.day.toISOString().slice(0, 10), type: row.type, events: Number(row.events), learners: Number(row.learners) }));
}

adminStatsRouter.get('/', async (req, res) => {
  const { from, to, toExclusive } = range(rangeQuery.parse(req.query));
  const rows = await daily(from, to);

  // Entonnoir : personnes distinctes par jour, additionnées sur la période (l'empreinte change chaque jour).
  const totals = Object.fromEntries(
    EVENT_TYPES.map((type) => {
      const own = rows.filter((row) => row.type === type);
      return [type, { events: own.reduce((sum, row) => sum + row.events, 0), learners: own.reduce((sum, row) => sum + row.learners, 0) }];
    }),
  );

  // Agrégats calculés par la base : jamais une ligne par compte ou par commande, même sur deux ans.
  const [byPathRaw, signupsByChannel, buyersByChannel, paidByPath, revenue, hardest, reported, activePremium, offerRaw, account, returnRaw] = await Promise.all([
    prisma.analyticsEvent.groupBy({
      by: ['pathCode', 'type'],
      where: { day: { gte: from, lte: to }, pathCode: { not: null } },
      _count: { _all: true },
    }),
    prisma.user.groupBy({
      by: ['acquisitionChannel'],
      where: { createdAt: { gte: from, lt: toExclusive }, role: 'LEARNER' },
      _count: { _all: true },
    }),
    prisma.user.groupBy({
      by: ['acquisitionChannel'],
      where: { createdAt: { gte: from, lt: toExclusive }, role: 'LEARNER', orders: { some: { status: 'PAID' } } },
      _count: { _all: true },
    }),
    prisma.$queryRaw<{ code: string | null; paid: bigint }[]>`
      SELECT p.code AS code, COUNT(*)::bigint AS paid
      FROM orders o JOIN users u ON u.id = o.user_id LEFT JOIN paths p ON p.id = u.path_id
      WHERE o.status = 'PAID' AND o.paid_at >= ${from} AND o.paid_at < ${toExclusive}
      GROUP BY p.code`,
    prisma.order.aggregate({ where: { status: 'PAID', paidAt: { gte: from, lt: toExclusive } }, _sum: { amountCents: true }, _count: { _all: true } }),
    // Questions les plus difficiles : taux de bonnes réponses le plus bas, avec assez de réponses pour être significatif.
    prisma.$queryRaw<{ id: number; reference: string; statement: string; attempts: bigint; correct: bigint }[]>`
      SELECT q.id, q.reference, q.statement, SUM(s.attempts) AS attempts, SUM(s.correct_count) AS correct
      FROM visitor_question_states s JOIN questions q ON q.id = s.question_id
      GROUP BY q.id
      HAVING SUM(s.attempts) >= 20
      ORDER BY SUM(s.correct_count)::float / SUM(s.attempts) ASC
      LIMIT 15`,
    prisma.questionReport.groupBy({ by: ['questionId'], where: { status: 'OPEN' }, _count: { _all: true }, orderBy: { _count: { questionId: 'desc' } }, take: 10 }),
    prisma.entitlement.findMany({ where: { revokedAt: null, startsAt: { lte: new Date() }, expiresAt: { gt: new Date() } }, distinct: ['userId'], select: { userId: true } }),
    // Offre Premium : où elle est vue, et où elle donne envie d'aller voir les tarifs.
    prisma.analyticsEvent.groupBy({
      by: ['place', 'type'],
      where: { day: { gte: from, lte: to }, type: { in: ['paywall_view', 'premium_click'] }, place: { not: null } },
      _count: { _all: true },
    }),
    accountFunnel(from, to),
    prisma.analyticsEvent.groupBy({
      by: ['place'],
      where: { day: { gte: from, lte: to }, type: 'return_day', place: { in: Object.keys(RETURN_DAY_PLACES) } },
      _count: { _all: true },
    }),
  ]);

  const returnVisitors = { firstDay: 0, week: 0, month: 0 };
  for (const group of returnRaw) returnVisitors[RETURN_DAY_PLACES[group.place as keyof typeof RETURN_DAY_PLACES]] = group._count._all;

  const byPath = new Map<string, Record<string, number>>();
  for (const group of byPathRaw) {
    const entry = byPath.get(group.pathCode!) ?? {};
    entry[group.type] = group._count._all;
    byPath.set(group.pathCode!, entry);
  }
  for (const row of paidByPath) {
    const code = row.code ?? 'sans-parcours';
    const entry = byPath.get(code) ?? {};
    entry.paid = (entry.paid ?? 0) + Number(row.paid);
    byPath.set(code, entry);
  }

  const byPlace = new Map<string, { views: number; clicks: number }>();
  for (const group of offerRaw) {
    const entry = byPlace.get(group.place!) ?? { views: 0, clicks: 0 };
    if (group.type === 'paywall_view') entry.views += group._count._all;
    else entry.clicks += group._count._all;
    byPlace.set(group.place!, entry);
  }

  const byChannel = new Map<string, { signups: number; buyers: number }>();
  for (const group of signupsByChannel) {
    const channel = group.acquisitionChannel ?? 'direct';
    const entry = byChannel.get(channel) ?? { signups: 0, buyers: 0 };
    entry.signups += group._count._all;
    byChannel.set(channel, entry);
  }
  for (const group of buyersByChannel) {
    const channel = group.acquisitionChannel ?? 'direct';
    const entry = byChannel.get(channel) ?? { signups: 0, buyers: 0 };
    entry.buyers += group._count._all;
    byChannel.set(channel, entry);
  }

  const reportedQuestions = await prisma.question.findMany({
    where: { id: { in: reported.map((group) => group.questionId) } },
    select: { id: true, reference: true, statement: true },
  });
  const reportedById = new Map(reportedQuestions.map((question) => [question.id, question]));

  res.json({
    period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
    totals,
    daily: rows,
    revenue: { orders: revenue._count._all, amountCents: revenue._sum.amountCents ?? 0 },
    activePremium: activePremium.length,
    byPath: [...byPath.entries()].map(([pathCode, counts]) => ({ pathCode, ...counts })),
    offerByPlace: [...byPlace.entries()]
      .map(([place, counts]) => ({ place, ...counts, clickRate: counts.views > 0 ? counts.clicks / counts.views : null }))
      .sort((a, b) => b.views - a.views),
    accountFunnel: account.funnel,
    accountWallByPlace: account.wallByPlace,
    returnVisitors,
    byChannel: [...byChannel.entries()]
      .map(([channel, counts]) => ({ channel, ...counts, conversion: counts.signups > 0 ? counts.buyers / counts.signups : null }))
      .sort((a, b) => b.signups - a.signups),
    hardestQuestions: hardest.map((row) => ({
      id: row.id,
      reference: row.reference,
      statement: row.statement,
      attempts: Number(row.attempts),
      successRate: Number(row.correct) / Number(row.attempts),
    })),
    mostReported: reported.map((group) => ({ ...reportedById.get(group.questionId), openReports: group._count._all })),
  });
});

adminStatsRouter.get('/export.csv', async (req, res) => {
  const { from, to } = range(rangeQuery.parse(req.query));
  const rows = await daily(from, to);
  res.set('Content-Disposition', `attachment; filename="statistiques-${from.toISOString().slice(0, 10)}-${to.toISOString().slice(0, 10)}.csv"`);
  res.type('text/csv; charset=utf-8').send(toCsv(['Jour', 'Événement', 'Nombre', 'Personnes distinctes'], rows.map((row) => [row.day, row.type, row.events, row.learners])));
});
