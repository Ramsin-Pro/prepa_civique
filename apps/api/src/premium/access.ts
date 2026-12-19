import type { Request, Response } from 'express';
import { config } from '../config.js';
import { prisma } from '../db.js';
import type { Prisma } from '../generated/prisma/client.js';
import { visitorHash } from '../http/visitor.js';

// Droits Premium (§5 : les droits dépendent d'un paiement confirmé et d'une période de validité)
// et limites de l'offre gratuite, annoncées clairement (parcours A, E07, E14).

export async function premiumUntil(userId: string | null | undefined): Promise<Date | null> {
  if (!userId) return null;
  const now = new Date();
  const entitlement = await prisma.entitlement.findFirst({
    where: { userId, revokedAt: null, startsAt: { lte: now }, expiresAt: { gt: now } },
    orderBy: { expiresAt: 'desc' },
    select: { expiresAt: true },
  });
  return entitlement?.expiresAt ?? null;
}

export async function accessOf(req: Request) {
  const until = await premiumUntil(req.auth?.userId);
  return { premium: until !== null, premiumUntil: until };
}

/**
 * Verrou des droits Premium des personnes données, jusqu'à la fin de la transaction. Tout ce qui ajoute, prolonge ou
 * révoque un accès le prend d'abord : sinon deux paiements confirmés au même instant liraient la même fin d'accès et
 * le second pass ne s'ajouterait pas au premier (30 jours perdus), ou une révocation n'avancerait pas un pass créé
 * pendant qu'elle se faisait. Pris dans un ordre fixe pour que deux transactions ne s'attendent jamais l'une l'autre.
 */
export async function lockEntitlements(tx: Prisma.TransactionClient, userIds: readonly string[]) {
  for (const userId of [...new Set(userIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`droits:${userId}`}))`;
  }
}

/** Date à partir de laquelle un nouvel accès s'ajoute : la fin de l'accès en cours le plus long, sinon maintenant. */
export async function accessEnd(tx: Prisma.TransactionClient, userId: string, now: Date): Promise<Date> {
  const current = await tx.entitlement.findFirst({
    where: { userId, revokedAt: null, expiresAt: { gt: now } },
    orderBy: { expiresAt: 'desc' },
    select: { expiresAt: true },
  });
  return current?.expiresAt ?? now;
}

/** Essai sans compte : questions prévues, et questions nouvelles encore possibles pour ce visiteur. */
export type AnonymousTrial = { questions: number; remaining: number };

// Essai gardé après la déconnexion (audit conversion du 21/11/2026, P2-7). À la connexion, les questions de l'essai
// passent au compte (mergeVisitorProgress) : sans trace, le navigateur retrouverait un essai neuf une fois déconnecté.
// Le cookie « essai » garde seulement le nombre de questions d'essai déjà rattachées à un compte depuis ce navigateur :
// ni identifiant, ni question, ni réponse. Comme le cookie « visiteur », il sert à appliquer la limite de l'offre
// gratuite. Le modifier ou l'effacer ne donne rien de plus qu'effacer ses cookies, qui redonne déjà un essai neuf.
const TRIAL_COOKIE = 'essai';
const TRIAL_COOKIE_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
// Plafond du nombre gardé : il ne sert qu'à le comparer à la taille de l'essai.
const TRIAL_COOKIE_CAP = 9999;

/**
 * Questions d'essai déjà rattachées à un compte depuis ce navigateur (cookie « essai »). 0 sans cookie, ou si sa valeur
 * n'est pas un entier de 1 à 4 chiffres (lettres, signe moins, valeur JSON « j:… » de cookie-parser, tableau…).
 */
export function trialUsedBefore(req: Request): number {
  const raw: unknown = req.cookies?.[TRIAL_COOKIE];
  return typeof raw === 'string' && /^\d{1,4}$/.test(raw) ? Number(raw) : 0;
}

/**
 * Après le rattachement de la progression d'essai à un compte (mergeVisitorProgress, à la connexion ou à l'inscription) :
 * ajoute au cookie « essai » les `merged` questions que le visiteur avait travaillées sans compte. Les connexions
 * successives s'additionnent ; deux connexions simultanées du même navigateur posent la même valeur. Rien n'est posé
 * pour un navigateur qui n'a pas commencé l'essai, ni si le rattachement a échoué (les questions restent alors comptées
 * comme questions du visiteur, et rejoindront le compte à la connexion suivante).
 */
export function keepTrialUsage(req: Request, res: Response, merged: number) {
  if (merged <= 0) return;
  res.cookie(TRIAL_COOKIE, String(Math.min(trialUsedBefore(req) + merged, TRIAL_COOKIE_CAP)), {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: TRIAL_COOKIE_MAX_AGE_MS,
    path: '/',
  });
}

/**
 * Essai sans compte d'un visiteur anonyme, ou null pour un compte connecté. L'essai se compte en questions travaillées
 * (une ligne de visitorQuestionState par question), tous parcours et modes confondus : rejouer une question déjà vue
 * ne compte pas de nouveau. Ces questions rejoignent le compte à l'inscription ou à la connexion (mergeVisitorProgress) ;
 * le cookie « essai » les compte encore après la déconnexion (keepTrialUsage).
 * `visitor` : empreinte du visiteur quand son cookie vient d'être créé par cette requête.
 */
export async function anonymousTrial(req: Request, visitor = visitorHash(req)): Promise<AnonymousTrial | null> {
  if (req.auth) return null;
  const answered = (visitor ? await prisma.visitorQuestionState.count({ where: { learnerKey: visitor } }) : 0) + trialUsedBefore(req);
  return { questions: config.anonymousTrialQuestions, remaining: Math.max(0, config.anonymousTrialQuestions - answered) };
}

type FreeCandidate = { id: number; topicId: number; reference: string; notion?: string | null };

/**
 * Questions ouvertes avec l'offre gratuite, par thème et jamais plus que la limite : les questions déjà travaillées,
 * complétées par des questions réparties entre les notions du thème (la première de chaque notion, puis la deuxième…),
 * pour que chaque fiche de révision garde son mini-quiz. Le choix est stable : toujours les mêmes questions.
 */
export function freeSelection(questions: readonly FreeCandidate[], seen: ReadonlySet<number>, perTopic: number): Set<number> {
  const allowed = new Set<number>();
  const byTopic = new Map<number, FreeCandidate[]>();
  for (const question of questions) {
    byTopic.set(question.topicId, [...(byTopic.get(question.topicId) ?? []), question]);
  }
  for (const topicQuestions of byTopic.values()) {
    const byNotion = new Map<string, FreeCandidate[]>();
    for (const question of [...topicQuestions].sort((a, b) => a.reference.localeCompare(b.reference))) {
      byNotion.set(question.notion ?? '', [...(byNotion.get(question.notion ?? '') ?? []), question]);
    }
    const queues = [...byNotion.values()];
    const ordered: FreeCandidate[] = [];
    for (let rank = 0; ordered.length < topicQuestions.length; rank += 1) {
      for (const queue of queues) {
        const question = queue[rank];
        if (question) ordered.push(question);
      }
    }

    // Les examens blancs sont tirés dans toute la banque : leurs questions comptent comme travaillées, mais
    // n'ouvrent jamais de place en plus. D'abord les questions travaillées de la sélection habituelle, puis les
    // autres questions travaillées, puis le reste de la sélection habituelle, dans la limite du thème.
    const usual = ordered.slice(0, perTopic);
    const prioritized = [
      ...usual.filter((question) => seen.has(question.id)),
      ...ordered.slice(perTopic).filter((question) => seen.has(question.id)),
      ...usual.filter((question) => !seen.has(question.id)),
    ];
    for (const question of prioritized.slice(0, perTopic)) allowed.add(question.id);
  }
  return allowed;
}

/** Ensemble des questions accessibles pour un apprenant gratuit, sur un parcours. */
export async function freeAllowedIds(learnerKey: string | null, pathId: number, visibleWhere: object): Promise<Set<number>> {
  const questions = await prisma.question.findMany({
    where: { ...visibleWhere, paths: { some: { pathId } } },
    select: { id: true, topicId: true, reference: true, notion: true },
  });
  const seen = learnerKey
    ? new Set(
        (
          await prisma.visitorQuestionState.findMany({
            where: { learnerKey, questionId: { in: questions.map((question) => question.id) } },
            select: { questionId: true },
          })
        ).map((state) => state.questionId),
      )
    : new Set<number>();
  return freeSelection(questions, seen, config.free.questionsPerTopic);
}

/**
 * Une question est ouverte avec l'offre gratuite si elle l'est sur au moins un des parcours donnés (ceux,
 * ouverts, auxquels elle appartient). Sans parcours, elle ne l'est sur aucun : seul le Premium y donne accès.
 */
export async function isFreeQuestion(
  learnerKey: string | null,
  questionId: number,
  pathIds: readonly number[],
  visibleWhere: object,
): Promise<boolean> {
  for (const pathId of new Set(pathIds)) {
    if ((await freeAllowedIds(learnerKey, pathId, visibleWhere)).has(questionId)) return true;
  }
  return false;
}

/**
 * Nombre d'examens blancs déjà commencés par l'apprenant. Pour un visiteur, les examens rattachés à un compte
 * lors d'une connexion comptent encore : il en garde une trace (voir mergeVisitorProgress).
 */
export async function examsStarted(learnerKey: string | null): Promise<number> {
  if (!learnerKey) return 0;
  return prisma.examAttempt.count({ where: { learnerKey } });
}
