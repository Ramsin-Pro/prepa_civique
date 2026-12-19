import { Router } from 'express';
import { z } from 'zod';
import { track } from '../audit.js';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError, accountRequired, notFound } from '../http/errors.js';
import { ensureLearner, learnerKey } from '../http/learner.js';
import { idParam } from '../http/params.js';
import { accessOf, anonymousTrial, freeAllowedIds, isFreeQuestion } from '../premium/access.js';
import { answerToken, answerTokenSchema, findByToken } from '../questions/answer-ids.js';
import { findGlossaryTerms } from '../questions/glossary.js';
import { glossaryEntries } from '../questions/glossary-store.js';
import { isDue, prioritize } from '../questions/learning.js';
import { correctAnswerOf, shuffle } from '../questions/logic.js';
import { loadStates, recordAnswers } from '../questions/progress.js';
import { examInProgress, inOpenExam, openAttemptWhere } from '../questions/exam-attempts.js';
import { idempotencyKeySchema, once } from '../questions/idempotency.js';
import { answerSourceSelect, presentQuestion, publicQuestionSelect } from '../questions/public.js';
import { assertCanReveal } from '../questions/reveal.js';
import { sheetOf, sheetsFor } from '../questions/sheets.js';
import { visibleWhere } from '../questions/visibility.js';

// Mode entraînement (§5, E07) : la correction est donnée après chaque réponse, et chaque réponse
// alimente la répétition espacée. L'offre gratuite ouvre un nombre limité de questions par thème.
// Sans compte, un essai de quelques questions (ANONYMOUS_TRIAL_QUESTIONS) : ensuite, un compte gratuit est demandé.
export const trainingRouter = Router();

const listQuery = z
  .object({
    path: z.string().min(1).max(120),
    // topic : un thème (éventuellement une notion, pour le mini-quiz d'une fiche) ; mixed : tous les thèmes,
    // ou un seul pour une série personnalisée ; review : les questions à revoir ; favorites : les questions mises de côté ;
    // errors : les questions manquées à la dernière réponse (E07, mode « erreurs »)
    mode: z.enum(['topic', 'mixed', 'review', 'favorites', 'errors']).default('topic'),
    topic: z.string().min(1).max(120).optional(),
    notion: z.string().min(1).max(120).optional(),
    // Filtres du catalogue (E07) : difficulté, questions jamais vues ou déjà travaillées
    difficulty: z.coerce.number().int().min(1).max(3).optional(),
    seen: z.enum(['new', 'seen']).optional(),
    // « S'entraîner par situations » (audit du 21/11/2026, R10) : seulement les mises en situation rédigées par l'équipe.
    // L'offre gratuite et l'essai sans compte s'appliquent comme pour toute série.
    type: z.enum(['situation']).optional(),
    // Questions précises (« Refaire en questions » après la révision à l'écoute) : mêmes droits que le reste.
    ids: z
      .string()
      .regex(/^\d{1,9}(,\d{1,9}){0,39}$/, 'La liste de questions est invalide.')
      .transform((value) => [...new Set(value.split(',').map(Number))])
      .optional(),
    // Sans limite donnée : 10 questions, ou toutes les questions demandées par `ids`.
    limit: z.coerce.number().int().min(1).max(40).optional(),
  })
  .refine((query) => query.mode !== 'topic' || query.topic, { message: 'Le thème est obligatoire.', path: ['topic'] });

trainingRouter.get('/questions', async (req, res) => {
  const { path, mode, topic, notion, difficulty, seen, type, ids: requested, limit = requested?.length ?? 10 } = listQuery.parse(req.query);
  const learner = learnerKey(req);
  const [access, trial] = await Promise.all([accessOf(req), anonymousTrial(req)]);
  // Chiffres de l'offre gratuite et de l'essai sans compte : le site les affiche, sans les écrire en dur.
  const accessInfo = {
    premium: access.premium,
    freeQuestionsPerTopic: config.free.questionsPerTopic,
    freeExams: config.free.exams,
    trial,
    accountRequired: false,
  };

  // Essai sans compte terminé : aucune nouvelle série, quel que soit le mode. Le site propose de créer un compte.
  if (trial?.remaining === 0) {
    res.json({ questions: [], access: { ...accessInfo, locked: 0, accountRequired: true } });
    return;
  }

  const pathRow = await prisma.path.findFirst({ where: { slug: path, active: true }, select: { id: true } });
  if (!pathRow || ((mode === 'favorites' || mode === 'review' || mode === 'errors') && !learner)) {
    res.json({ questions: [], access: { ...accessInfo, locked: 0 } });
    return;
  }

  const candidates = await prisma.question.findMany({
    where: {
      ...visibleWhere,
      paths: { some: { pathId: pathRow.id } },
      ...((mode === 'topic' || mode === 'mixed') && topic ? { topic: { slug: topic }, ...(notion ? { notion } : {}) } : {}),
      ...(difficulty ? { difficulty } : {}),
      ...(type === 'situation' ? { type: 'ORIGINAL_SITUATION' as const } : {}),
      ...(requested ? { id: { in: requested } } : {}),
      ...(mode === 'favorites' ? { favorites: { some: { learnerKey: learner! } } } : {}),
      ...(mode === 'errors' ? { learnerStates: { some: { learnerKey: learner!, lastCorrect: false } } } : {}),
      // Les questions d'un examen blanc en cours ne sont pas proposées : leur correction attend la fin de l'examen.
      ...(learner ? { examItems: { none: { attempt: openAttemptWhere(learner) } } } : {}),
    },
    select: { id: true },
  });
  let ids = candidates.map((question) => question.id);
  let locked = 0;
  if (!access.premium) {
    const allowed = await freeAllowedIds(learner, pathRow.id, visibleWhere);
    locked = ids.filter((id) => !allowed.has(id)).length;
    ids = ids.filter((id) => allowed.has(id));
  }

  const states = learner ? await loadStates(learner, ids) : new Map<number, { dueAt: Date }>();
  if (seen) ids = ids.filter((id) => states.has(id) === (seen === 'seen'));
  const now = new Date();
  let ordered =
    mode === 'errors'
      ? shuffle(ids)
      : mode === 'review'
      ? shuffle(ids.filter((id) => {
          const state = states.get(id);
          return state !== undefined && isDue(state, now);
        }))
      : prioritize(ids, states, now);
  // Pendant l'essai sans compte, les questions déjà vues restent rejouables ; les nouvelles s'arrêtent à ce qui reste.
  if (trial) {
    let fresh = 0;
    ordered = ordered.filter((id) => states.has(id) || fresh++ < trial.remaining);
  }
  const chosen = ordered.slice(0, limit);

  const [rows, glossary, favorites] = await Promise.all([
    // Le lieu d'une mise en situation (R10) s'affiche en bandeau au-dessus de la scène.
    prisma.question.findMany({ where: { id: { in: chosen } }, select: { ...publicQuestionSelect, scenePlace: true } }),
    glossaryEntries(),
    learner
      ? prisma.visitorFavorite.findMany({ where: { learnerKey: learner, questionId: { in: chosen } }, select: { questionId: true } })
      : Promise.resolve([]),
  ]);
  const favoriteIds = new Set(favorites.map((favorite) => favorite.questionId));
  const byId = new Map(rows.map((row) => [row.id, row]));
  const questions = chosen.flatMap((id) => {
    const row = byId.get(id);
    return row ? [{ ...presentQuestion(row, glossary, favoriteIds.has(id)), scenePlace: row.scenePlace }] : [];
  });

  res.json({ questions, access: { ...accessInfo, locked } });
});

// Révision à l'écoute (R8) : la bonne réponse, son explication et sa source, sans réponse de la personne.
// Rien n'est enregistré : ni état de révision, ni compteur. Les champs sont ceux que la correction donne déjà.
trainingRouter.get('/questions/:id/reveal', async (req, res) => {
  const id = idParam.parse(req.params.id);
  const question = await prisma.question.findFirst({
    where: { id, ...visibleWhere },
    select: {
      explanation: true,
      verifiedAt: true,
      answers: { select: { id: true, isCorrect: true } },
      answerSource: answerSourceSelect,
      paths: { where: { path: { active: true } }, select: { pathId: true } },
    },
  });
  if (!question) throw notFound('Question introuvable.');
  await assertCanReveal(req, id, question.paths.map((path) => path.pathId));

  res.set('Cache-Control', 'private, no-store');
  res.json({
    correctAnswerId: answerToken(correctAnswerOf(question.answers)),
    explanation: question.explanation,
    answerSource: question.answerSource,
    verifiedAt: question.verifiedAt,
  });
});

// La proposition choisie est désignée par son identifiant opaque, celui reçu avec la question.
const checkBody = z.object({ answerId: answerTokenSchema });

trainingRouter.post('/questions/:id/check', async (req, res) => {
  const id = idParam.parse(req.params.id);
  const { answerId } = checkBody.parse(req.body);
  const rawKey = req.get('Idempotency-Key');
  const idempotencyKey = rawKey === undefined ? undefined : idempotencyKeySchema.parse(rawKey);

  const question = await prisma.question.findFirst({
    where: { id, ...visibleWhere },
    select: {
      explanation: true,
      verifiedAt: true,
      topicId: true,
      notion: true,
      answers: { select: { id: true, isCorrect: true } },
      answerSource: answerSourceSelect,
      // Les parcours ouverts seulement : ce sont ceux où la question peut être proposée à l'entraînement.
      paths: { where: { path: { active: true } }, select: { path: { select: { id: true, code: true } } } },
    },
  });
  if (!question) throw notFound('Question introuvable.');
  const chosen = findByToken(question.answers, answerId);
  if (!chosen) {
    throw new HttpError(400, 'invalid_answer', "Cette réponse n'appartient pas à la question.");
  }

  // En mode examen, aucune correction avant la soumission finale (§5) : l'entraînement ne doit pas servir à la contourner.
  const existingLearner = learnerKey(req);
  if (existingLearner && (await inOpenExam(existingLearner, id))) throw examInProgress();

  // Essai sans compte terminé : une question déjà travaillée se rejoue, une nouvelle demande un compte.
  // Le site ne propose plus de série à ce moment-là : ce refus ne coupe jamais une série commencée dans l'essai.
  const trial = await anonymousTrial(req);
  if (trial?.remaining === 0) {
    const seenBefore = existingLearner
      ? await prisma.visitorQuestionState.count({ where: { learnerKey: existingLearner, questionId: id } })
      : 0;
    if (seenBefore === 0) throw accountRequired();
  }

  // L'offre gratuite ne corrige que les questions qu'elle ouvre, sur l'un des parcours de la question :
  // une question sans parcours ouvert, ou réservée au Premium sur chacun, n'est corrigée qu'en Premium.
  const access = await accessOf(req);
  if (!access.premium && !(await isFreeQuestion(existingLearner, id, question.paths.map(({ path }) => path.id), visibleWhere))) {
    throw new HttpError(403, 'premium_required', 'Cette question fait partie de l’offre Premium.');
  }

  const correctAnswerId = correctAnswerOf(question.answers);
  const correct = chosen.id === correctAnswerId;
  const learner = ensureLearner(req, res);
  // Une réponse renvoyée (double clic, coupure de connexion) ne compte qu'une fois : ni boîte de plus, ni mesure en double.
  // Avec la même clé Idempotency-Key, même des heures plus tard ; sans clé, dans les 60 s (REPLAY_WINDOW_MS).
  const record = async () => {
    const { state, replay } = (await recordAnswers(learner, [{ questionId: id, correct }], { ignoreReplays: true })).get(id)!;
    if (!replay) await track('training_answer', { learnerKey: learner, pathCode: question.paths[0]?.path.code });
    return state;
  };
  const [{ result: state }, glossary, sheets] = await Promise.all([
    once(`entrainement|${learner}|${id}|${chosen.id}`, idempotencyKey, record),
    glossaryEntries(),
    sheetsFor([question]),
  ]);
  // Questions d'essai restantes après cette réponse (null pour un compte) : le site l'affiche pendant l'essai.
  const trialAfter = trial ? await anonymousTrial(req, learner) : null;

  res.json({
    correct,
    correctAnswerId: answerToken(correctAnswerId),
    explanation: question.explanation,
    answerSource: question.answerSource,
    verifiedAt: question.verifiedAt,
    glossary: findGlossaryTerms([question.explanation], glossary),
    nextReviewAt: state.dueAt,
    sheet: sheetOf(sheets, question),
    trial: trialAfter,
  });
});
