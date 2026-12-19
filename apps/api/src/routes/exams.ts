import { Router, type Request } from 'express';
import { limiter } from '../http/rate-limit.js';
import { z } from 'zod';
import { track } from '../audit.js';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError, accountRequired, notFound } from '../http/errors.js';
import { ensureLearner, learnerKey } from '../http/learner.js';
import { idParam, uuidParam } from '../http/params.js';
import { accessOf, examsStarted } from '../premium/access.js';
import { answerToken, answerTokenSchema } from '../questions/answer-ids.js';
import { attemptItemsAsShown } from '../questions/attempt-content.js';
import {
  UNTIMED_EXAM_DAYS,
  expiryFor,
  finishAttempt,
  finishExpiredAttempts,
  grantedSeconds,
  publicMode,
  publicTiming,
  thresholdOf,
} from '../questions/exam-attempts.js';
import { drawForTemplate, examPool } from '../questions/exam-draw.js';
import { NotEnoughQuestionsError, canStillAnswer, correctAnswerOf, scoreExam, shuffle } from '../questions/logic.js';
import { answerSourceSelect } from '../questions/public.js';
import { sheetOf, sheetsFor } from '../questions/sheets.js';

// Mode examen blanc (E10, E11) : questions tirées selon le modèle d'examen actif et sa répartition par thème,
// réponses enregistrées au fil de l'eau, score calculé uniquement côté serveur à la fin.
// Commencer un examen demande un compte ; la présentation et la liste restent lisibles sans compte, et un examen
// commencé avant cette règle se termine normalement.
// Deux modes (décision n° 34) : « comme le jour de l'examen », par défaut, et « examen personnalisé » (plus de temps,
// lecture à voix haute, texte plus grand). Le mode est choisi au départ et ne change plus ; la fin du temps est
// toujours calculée ici. Seul le mode réel dit si le seuil est atteint. Un seul examen en cours par parcours.
export const examsRouter = Router();

// Fin du temps et règles de la tentative : questions/exam-attempts.ts. Réexporté pour les tests.
export { UNTIMED_EXAM_DAYS };

// Chaque examen crée une quarantaine de lignes : on limite les créations par adresse IP.
const startLimiter = limiter({ windowMs: 60 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false });

const pathQuery = z.object({ path: z.string().min(1).max(120) });

/**
 * Apprenant à qui l'examen demandé doit appartenir. Sans session, un examen rattaché à un compte répond 401 : la session
 * a expiré, le site propose de se reconnecter pour le reprendre. Connecté avec un autre compte, l'examen d'autrui reste
 * introuvable (404), sans rien dire de son existence.
 */
async function attemptLearner(req: Request, attemptId: string): Promise<string> {
  if (!req.auth) {
    const attempt = await prisma.examAttempt.findUnique({ where: { id: attemptId }, select: { learnerKey: true } });
    if (attempt?.learnerKey.startsWith('user:')) {
      throw new HttpError(401, 'unauthenticated', 'Votre session a expiré. Reconnectez-vous pour reprendre votre examen blanc.');
    }
  }
  const visitor = learnerKey(req);
  if (!visitor) throw notFound('Examen blanc introuvable.');
  return visitor;
}

async function activeTemplate(pathSlug: string) {
  return prisma.examTemplate.findFirst({
    where: { active: true, path: { slug: pathSlug, active: true } },
    orderBy: { version: 'desc' },
    include: {
      path: { select: { slug: true, title: true, code: true } },
      quotas: { select: { kind: true, notion: true, count: true, topicId: true, topic: { select: { slug: true, title: true, position: true } } } },
    },
  });
}

type Template = NonNullable<Awaited<ReturnType<typeof activeTemplate>>>;

/** Composition affichée sur l'écran de préparation (E10) : nombre de questions par thème. */
function composition(template: Template) {
  const byTopic = new Map<string, { topic: { slug: string; title: string }; position: number; knowledge: number; situation: number }>();
  for (const quota of template.quotas) {
    const entry = byTopic.get(quota.topic.slug) ?? {
      topic: { slug: quota.topic.slug, title: quota.topic.title },
      position: quota.topic.position,
      knowledge: 0,
      situation: 0,
    };
    if (quota.kind === 'SITUATION') entry.situation += quota.count;
    else entry.knowledge += quota.count;
    byTopic.set(quota.topic.slug, entry);
  }
  return [...byTopic.values()].sort((a, b) => a.position - b.position).map(({ position: _position, ...entry }) => entry);
}

examsRouter.get('/template', async (req, res) => {
  const { path } = pathQuery.parse(req.query);
  const template = await activeTemplate(path);
  if (!template) throw notFound("Aucun examen blanc n'est disponible pour ce parcours.");

  let available = true;
  try {
    drawForTemplate(template, await examPool(template.pathId));
  } catch (error) {
    if (!(error instanceof NotEnoughQuestionsError)) throw error;
    available = false;
  }

  res.json({
    path: { slug: template.path.slug, title: template.path.title },
    version: template.version,
    questionCount: template.knowledgeCount + template.situationCount,
    knowledgeCount: template.knowledgeCount,
    situationCount: template.situationCount,
    durationSeconds: template.durationSeconds,
    // Examen personnalisé : le temps majoré d'un tiers, et la durée d'ouverture d'un examen sans limite de temps.
    extendedDurationSeconds: grantedSeconds('EXTENDED', template.durationSeconds),
    untimedDays: UNTIMED_EXAM_DAYS,
    passThreshold: template.passThreshold,
    regulatoryRef: template.regulatoryRef,
    composition: composition(template),
    available,
    access: await examAccess(req),
  });
});

/**
 * Examens blancs encore possibles : illimités en Premium, limités dans l'offre gratuite (annoncé clairement, E14).
 * `accountRequired` : visiteur sans compte, qui doit en créer un avant de commencer ; `freeExams` est le nombre
 * d'examens de l'offre gratuite, affiché dans l'invitation à créer un compte.
 */
async function examAccess(req: Request) {
  const access = await accessOf(req);
  const common = { freeExams: config.free.exams, accountRequired: !req.auth };
  if (access.premium) return { premium: true, freeExamsLeft: null, ...common };
  return { premium: false, freeExamsLeft: Math.max(0, config.free.exams - (await examsStarted(learnerKey(req)))), ...common };
}

/** Examen en cours à reprendre, et examens terminés, pour le visiteur. */
examsRouter.get('/', async (req, res) => {
  const { path } = pathQuery.parse(req.query);
  const visitor = learnerKey(req);
  if (!visitor) {
    res.json({ active: null, finished: [] });
    return;
  }
  // Un examen abandonné dont le temps est écoulé est corrigé maintenant : il rejoint l'historique.
  await finishExpiredAttempts(visitor);
  const where = { learnerKey: visitor, template: { path: { slug: path } } };
  const [active, finished] = await Promise.all([
    prisma.examAttempt.findFirst({
      where: { ...where, endedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { startedAt: 'desc' },
      select: { id: true, startedAt: true, expiresAt: true, mode: true, timing: true },
    }),
    prisma.examAttempt.findMany({
      where: { ...where, endedAt: { not: null } },
      orderBy: { endedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        endedAt: true,
        score: true,
        mode: true,
        template: { select: { passThreshold: true, knowledgeCount: true, situationCount: true } },
      },
    }),
  ]);
  res.json({
    active: active && { ...active, mode: publicMode(active.mode), timing: publicTiming(active.timing) },
    finished: finished.map(({ template, mode, ...exam }) => ({
      ...exam,
      mode: publicMode(mode),
      total: template.knowledgeCount + template.situationCount,
      passThreshold: template.passThreshold,
      thresholdReached: thresholdOf(mode, exam.score, template.passThreshold),
    })),
  });
});

/**
 * Vue d'une tentative pour son auteur. Avant la fin, elle ne contient jamais la bonne réponse :
 * les champs sont recopiés un par un plutôt que renvoyés tels quels. Les propositions n'y sont désignées
 * que par leur identifiant opaque, jamais par leur numéro en base.
 */
async function examView(attemptId: string, visitor: string) {
  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, learnerKey: visitor },
    select: {
      id: true,
      startedAt: true,
      expiresAt: true,
      endedAt: true,
      mode: true,
      timing: true,
      readAloud: true,
      largeText: true,
      template: {
        select: { version: true, durationSeconds: true, passThreshold: true, path: { select: { slug: true, title: true } } },
      },
      items: {
        orderBy: { position: 'asc' },
        select: {
          position: true,
          answerOrder: true,
          answerId: true,
          question: {
            select: {
              id: true,
              type: true,
              status: true,
              statement: true,
              explanation: true,
              topicId: true,
              notion: true,
              scenePlace: true,
              topic: { select: { slug: true, title: true, position: true } },
              statementSource: { select: { label: true, url: true } },
              answerSource: answerSourceSelect,
              answers: { select: { id: true, text: true, isCorrect: true, position: true } },
            },
          },
        },
      },
    },
  });
  if (!attempt) throw notFound('Examen blanc introuvable.');

  const items = await attemptItemsAsShown(attempt.startedAt, attempt.items);
  const questions = items.map(({ position, answerId, question, shown }) => ({
    position,
    id: question.id,
    type: question.type,
    inReview: shown.status !== 'PUBLISHED',
    statement: shown.statement,
    // Lieu d'une mise en situation (R10) : un repère de contexte, sans rien de la correction.
    scenePlace: question.scenePlace,
    topic: { slug: question.topic.slug, title: question.topic.title },
    statementSource: question.statementSource,
    answers: shown.answers.map((answer) => ({ id: answerToken(answer.id), text: answer.text })),
    answerId: answerId === null ? null : answerToken(answerId),
  }));

  let result = null;
  if (attempt.endedAt) {
    const graded = items.map(({ position, answerId, question, shown }) => ({
      position,
      question,
      shown,
      topic: { slug: question.topic.slug, title: question.topic.title },
      chosenAnswerId: answerId,
      correctAnswerId: correctAnswerOf(shown.answers),
    }));
    // Les thèmes dans l'ordre officiel, comme sur l'écran de préparation.
    const topicOrder = new Map(attempt.items.map(({ question }) => [question.topic.slug, question.topic.position]));
    const score = scoreExam(graded, attempt.template.passThreshold);
    score.byTopic.sort((a, b) => (topicOrder.get(a.slug) ?? 0) - (topicOrder.get(b.slug) ?? 0));
    const sheets = await sheetsFor(attempt.items.map(({ question }) => question));
    result = {
      ...score,
      thresholdReached: thresholdOf(attempt.mode, score.score, attempt.template.passThreshold),
      corrections: graded.map(({ position, question, shown, chosenAnswerId, correctAnswerId }) => ({
        position,
        questionId: question.id,
        chosenAnswerId: chosenAnswerId === null ? null : answerToken(chosenAnswerId),
        correctAnswerId: answerToken(correctAnswerId),
        correct: chosenAnswerId === correctAnswerId,
        explanation: shown.explanation,
        answerSource: question.answerSource,
        sheet: sheetOf(sheets, question),
      })),
    };
  }

  return {
    id: attempt.id,
    path: attempt.template.path,
    templateVersion: attempt.template.version,
    mode: publicMode(attempt.mode),
    // Réglages fixés au départ : l'écran de l'examen les applique, sans pouvoir les changer en cours de route.
    options: { timing: publicTiming(attempt.timing), readAloud: attempt.readAloud, largeText: attempt.largeText },
    // Durée accordée pour cette tentative (null : sans limite de temps) ; c'est la fin (expiresAt) qui fait foi.
    durationSeconds: grantedSeconds(attempt.timing, attempt.template.durationSeconds),
    passThreshold: attempt.template.passThreshold,
    startedAt: attempt.startedAt,
    expiresAt: attempt.expiresAt,
    endedAt: attempt.endedAt,
    questions,
    result,
  };
}

// Sans mode, l'examen se passe comme le jour de l'examen. Les réglages ne valent que pour l'examen personnalisé :
// les envoyer avec le mode réel est refusé, plutôt qu'ignoré en silence.
const startBody = z
  .object({
    path: z.string().min(1),
    mode: z.enum(['real', 'custom']).default('real'),
    options: z
      .strictObject({
        timing: z.enum(['standard', 'extended', 'untimed']).default('standard'),
        readAloud: z.boolean().default(false),
        largeText: z.boolean().default(false),
      })
      .optional(),
  })
  .refine((body) => body.mode === 'custom' || body.options === undefined, {
    message: 'Les réglages ne valent que pour un examen personnalisé.',
    path: ['options'],
  });

/** Réglages enregistrés d'une tentative, d'après le mode demandé au départ. */
function settingsFor(mode: 'real' | 'custom', options: z.infer<typeof startBody>['options']) {
  if (mode === 'real') return { mode: 'REAL' as const, timing: 'STANDARD' as const, readAloud: false, largeText: false };
  return {
    mode: 'CUSTOM' as const,
    timing: (options?.timing ?? 'standard').toUpperCase() as 'STANDARD' | 'EXTENDED' | 'UNTIMED',
    readAloud: options?.readAloud ?? false,
    largeText: options?.largeText ?? false,
  };
}

const freeExamsUsedUp = () =>
  new HttpError(
    403,
    'premium_required',
    `L’offre gratuite comprend ${config.free.exams} examen${config.free.exams > 1 ? 's' : ''} blanc${config.free.exams > 1 ? 's' : ''}. Passez au Premium pour en faire d’autres.`,
  );

/**
 * Commence un examen blanc. Les départs d'un même apprenant passent un par un (verrou PostgreSQL le temps de la
 * transaction) : un double clic ou deux onglets ne créent jamais deux examens, et l'examen gratuit n'est compté qu'une
 * fois. Un examen déjà en cours sur ce parcours est rendu tel quel s'il a les mêmes réglages (200) ; avec d'autres
 * réglages, le départ est refusé : le mode ne change pas en cours de route.
 */
examsRouter.post('/', startLimiter, async (req, res) => {
  const { path, mode, options } = startBody.parse(req.body);
  const template = await activeTemplate(path);
  if (!template) throw notFound("Aucun examen blanc n'est disponible pour ce parcours.");
  if (!req.auth) throw accountRequired('L’examen blanc demande un compte gratuit. Créez votre compte pour commencer : vos réponses sont gardées.');

  let drawn: number[];
  try {
    drawn = drawForTemplate(template, await examPool(template.pathId));
  } catch (error) {
    if (error instanceof NotEnoughQuestionsError) {
      throw new HttpError(409, 'not_enough_questions', "Il n'y a pas encore assez de questions publiées pour un examen blanc complet.");
    }
    throw error;
  }
  const answers = await prisma.answer.findMany({ where: { questionId: { in: drawn } }, select: { id: true, questionId: true } });
  const answerIdsByQuestion = new Map<number, number[]>();
  for (const { id, questionId } of answers) {
    answerIdsByQuestion.set(questionId, [...(answerIdsByQuestion.get(questionId) ?? []), id]);
  }

  const settings = settingsFor(mode, options);
  const visitor = ensureLearner(req, res);
  const { premium } = await accessOf(req);

  const { id, created } = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`examen-blanc:${visitor}`}))`;
    const now = new Date();
    const running = await tx.examAttempt.findFirst({
      where: { learnerKey: visitor, endedAt: null, expiresAt: { gt: now }, template: { pathId: template.pathId } },
      orderBy: { startedAt: 'desc' },
      select: { id: true, mode: true, timing: true, readAloud: true, largeText: true },
    });
    if (running) {
      const same =
        running.mode === settings.mode &&
        running.timing === settings.timing &&
        running.readAloud === settings.readAloud &&
        running.largeText === settings.largeText;
      if (!same) {
        throw new HttpError(
          409,
          'exam_in_progress',
          'Vous avez déjà un examen blanc en cours sur ce parcours. Reprenez-le ou terminez-le avant d’en commencer un autre.',
        );
      }
      return { id: running.id, created: false };
    }
    // Les deux modes comptent : un examen personnalisé utilise aussi l'examen blanc de l'offre gratuite.
    if (!premium && (await tx.examAttempt.count({ where: { learnerKey: visitor } })) >= config.free.exams) throw freeExamsUsedUp();

    const attempt = await tx.examAttempt.create({
      data: {
        templateId: template.id,
        learnerKey: visitor,
        startedAt: now,
        ...settings,
        expiresAt: expiryFor(now, settings.timing, template.durationSeconds),
        items: {
          create: drawn.map((questionId, position) => ({
            questionId,
            position,
            answerOrder: shuffle(answerIdsByQuestion.get(questionId) ?? []),
          })),
        },
      },
      select: { id: true },
    });
    return { id: attempt.id, created: true };
  });

  // Le mode est noté avec l'événement : part des examens personnalisés, puis des examens réels qui suivent (R17).
  if (created) await track('exam_start', { learnerKey: visitor, pathCode: template.path.code, place: mode === 'custom' ? 'personnalise' : 'reel' });
  res.status(created ? 201 : 200).json(await examView(id, visitor));
});

examsRouter.get('/:id', async (req, res) => {
  const id = uuidParam.parse(req.params.id);
  const visitor = await attemptLearner(req, id);
  await finishExpiredAttempts(visitor);
  res.json(await examView(id, visitor));
});

const answerBody = z.object({
  // Identifiant opaque de la proposition choisie ; null efface la réponse donnée à cette question
  answerId: answerTokenSchema.nullable(),
});

examsRouter.put('/:id/answers/:questionId', async (req, res) => {
  const id = uuidParam.parse(req.params.id);
  const questionId = idParam.parse(req.params.questionId);
  const { answerId } = answerBody.parse(req.body);
  const visitor = await attemptLearner(req, id);

  const item = await prisma.examAttemptQuestion.findFirst({
    where: { attemptId: id, questionId, attempt: { learnerKey: visitor } },
    select: { id: true, answerOrder: true },
  });
  if (!item) throw notFound("Cette question ne fait pas partie de l'examen blanc.");
  // Seules les propositions tirées pour cette question sont acceptées.
  const chosenId = answerId === null ? null : item.answerOrder.find((candidate) => answerToken(candidate) === answerId);
  if (chosenId === undefined) {
    throw new HttpError(400, 'invalid_answer', "Cette réponse n'appartient pas à la question.");
  }

  // La tentative est verrouillée le temps d'enregistrer la réponse : une fin d'examen demandée au même moment attend,
  // et une réponse arrivée après la fin est refusée, jamais enregistrée après le calcul du score.
  await prisma.$transaction(async (tx) => {
    const [attempt] = await tx.$queryRaw<{ ended_at: Date | null; expires_at: Date }[]>`
      SELECT ended_at, expires_at FROM exam_attempts WHERE id = ${id}::uuid FOR UPDATE`;
    if (!attempt) throw notFound('Examen blanc introuvable.');
    if (attempt.ended_at) throw new HttpError(409, 'exam_finished', 'Cet examen blanc est terminé.');
    if (!canStillAnswer(attempt.expires_at, new Date())) throw new HttpError(409, 'time_over', "Le temps de l'examen blanc est écoulé.");
    await tx.examAttemptQuestion.update({
      where: { id: item.id },
      data: { answerId: chosenId, answeredAt: chosenId === null ? null : new Date() },
    });
  });
  res.status(204).end();
});

// Terminer deux fois renvoie le même résultat : le score n'est calculé qu'une fois (finishAttempt).
examsRouter.post('/:id/finish', async (req, res) => {
  const id = uuidParam.parse(req.params.id);
  const visitor = await attemptLearner(req, id);
  if (!(await prisma.examAttempt.count({ where: { id, learnerKey: visitor } }))) throw notFound('Examen blanc introuvable.');
  await finishAttempt(id, visitor);
  res.json(await examView(id, visitor));
});
