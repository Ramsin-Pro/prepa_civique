import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// Les deux modes de l'examen blanc (décision n° 34) : « comme le jour de l'examen », par défaut, et « examen
// personnalisé » (temps majoré d'un tiers ou sans limite, lecture à voix haute, texte plus grand). La fin du temps est
// calculée et appliquée par le serveur ; le mode est fixé au départ, rendu dans le résultat et l'historique, et compte
// pour l'offre gratuite. La configuration est lue au chargement : on fixe l'offre gratuite avant d'importer l'application.
process.env.FREE_QUESTIONS_PER_TOPIC = '1';
process.env.FREE_EXAMS = '1';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { ANSWER_GRACE_MS } = await import('../../src/questions/logic.js');
const { UNTIMED_EXAM_DAYS } = await import('../../src/routes/exams.js');
const { clipHash } = await import('../../src/speech/azure.js');
const { questionSpeech, speechText } = await import('../../src/speech/text.js');
const { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];
const clipHashes: string[] = [];
const FAKE_MP3 = Buffer.from('ID3-extrait-de-test-examen');
const MINUTE = 60 * 1000;
const EXAM_SECONDS = 45 * 60;

type ExamQuestion = { id: number; statement: string; answers: { id: string; text: string }[] };

/** Compte connecté : gratuit par défaut, Premium sur demande (examens blancs illimités). */
async function newLearner({ premium = false } = {}) {
  const user = await createUser();
  created.push(user.id);
  if (premium) {
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 30 * 24 * 60 * MINUTE) } });
  }
  return loginAs(app, user.email);
}

/** Avance l'horloge du serveur (et seulement elle : les minuteries restent réelles pour les requêtes). */
function clockAt(time: number) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(time);
}

const startOf = (exam: { startedAt: string }) => new Date(exam.startedAt).getTime();

/** Envoie une réponse à la première question de l'examen. */
const answerFirst = (agent: request.Agent, exam: { id: string; questions: ExamQuestion[] }) => {
  const question = exam.questions[0]!;
  return agent.put(`/api/exams/${exam.id}/answers/${question.id}`).send({ answerId: question.answers[0]!.id });
};

beforeAll(async () => {
  // 6 questions de connaissance et 2 mises en situation ; une seule question gratuite par thème.
  fixture = await createTestPath({ knowledge: 6, situations: 2 });
  await prisma.examTemplate.create({
    data: { pathId: fixture.path.id, version: 1, knowledgeCount: 3, situationCount: 1, durationSeconds: EXAM_SECONDS, passThreshold: 3, active: true },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(async () => {
  await deleteUsers(created);
  await prisma.speechClip.deleteMany({ where: { hash: { in: clipHashes } } });
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('présentation des modes', () => {
  it('annonce le temps majoré d’un tiers et la durée d’ouverture d’un examen sans limite', async () => {
    const res = await request(app).get('/api/exams/template').query({ path: fixture.path.slug });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ durationSeconds: EXAM_SECONDS, extendedDurationSeconds: 60 * 60, untimedDays: UNTIMED_EXAM_DAYS });
  });
});

describe('comme le jour de l’examen', () => {
  it('est le mode par défaut : 45 minutes, sans aide, fin calculée par le serveur', async () => {
    const agent = await newLearner({ premium: true });
    const res = await agent.post('/api/exams').send({ path: fixture.path.slug });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      mode: 'real',
      options: { timing: 'standard', readAloud: false, largeText: false },
      durationSeconds: EXAM_SECONDS,
    });
    expect(new Date(res.body.expiresAt).getTime() - startOf(res.body)).toBe(EXAM_SECONDS * 1000);

    // Un seul examen en cours par parcours : redemander le même mode rend l'examen déjà commencé.
    const explicit = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'real' });
    expect(explicit.status).toBe(200);
    expect(explicit.body).toMatchObject({ id: res.body.id, mode: 'real' });
  });

  it('accepte les réponses jusqu’à 45 minutes, les refuse ensuite', async () => {
    const agent = await newLearner({ premium: true });
    const exam = (await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'real' })).body;

    clockAt(startOf(exam) + 44 * MINUTE);
    expect((await answerFirst(agent, exam)).status).toBe(204);

    clockAt(startOf(exam) + 45 * MINUTE + ANSWER_GRACE_MS + 1000);
    const late = await answerFirst(agent, exam);
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('time_over');
    // Le temps écoulé, l'examen n'est plus proposé à la reprise.
    expect((await agent.get('/api/exams').query({ path: fixture.path.slug })).body.active).toBeNull();
  });

  it('refuse des réglages avec le mode réel, et des réglages inconnus', async () => {
    const agent = await newLearner({ premium: true });
    const withOptions = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'real', options: { readAloud: true } });
    expect(withOptions.status).toBe(400);
    const unknown = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { lexique: true } });
    expect(unknown.status).toBe(400);
    const badMode = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'facile' });
    expect(badMode.status).toBe(400);
  });
});

describe('examen personnalisé', () => {
  it('avec 1 heure : la fin tombe à 60 minutes', async () => {
    const agent = await newLearner({ premium: true });
    const res = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { timing: 'extended' } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      mode: 'custom',
      options: { timing: 'extended', readAloud: false, largeText: false },
      durationSeconds: 60 * 60,
    });
    expect(new Date(res.body.expiresAt).getTime() - startOf(res.body)).toBe(60 * MINUTE);

    clockAt(startOf(res.body) + 50 * MINUTE);
    expect((await answerFirst(agent, res.body)).status).toBe(204);
    clockAt(startOf(res.body) + 60 * MINUTE + ANSWER_GRACE_MS + 1000);
    expect((await answerFirst(agent, res.body)).status).toBe(409);
  });

  it('sans limite de temps : les réponses restent acceptées après 45 minutes, et l’examen reste à reprendre', async () => {
    const agent = await newLearner({ premium: true });
    const res = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { timing: 'untimed' } });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ mode: 'custom', options: { timing: 'untimed' }, durationSeconds: null });
    // Pas de chronomètre, mais une fin calculée par le serveur, bien au-delà d'une séance.
    expect(new Date(res.body.expiresAt).getTime() - startOf(res.body)).toBe(UNTIMED_EXAM_DAYS * 24 * 60 * MINUTE);

    for (const elapsed of [46 * MINUTE, 3 * 60 * MINUTE, 2 * 24 * 60 * MINUTE]) {
      clockAt(startOf(res.body) + elapsed);
      expect((await answerFirst(agent, res.body)).status).toBe(204);
    }
    const history = await agent.get('/api/exams').query({ path: fixture.path.slug });
    expect(history.body.active).toMatchObject({ id: res.body.id, mode: 'custom', timing: 'untimed' });

    // Le délai d'ouverture passé, l'examen se termine comme les autres.
    clockAt(startOf(res.body) + UNTIMED_EXAM_DAYS * 24 * 60 * MINUTE + ANSWER_GRACE_MS + 1000);
    expect((await answerFirst(agent, res.body)).status).toBe(409);
  });

  it('garde ses réglages du début à la fin, sans moyen d’en changer', async () => {
    const agent = await newLearner({ premium: true });
    const options = { timing: 'untimed', readAloud: true, largeText: true };
    const exam = (await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options })).body;
    expect(exam.options).toEqual(options);

    // Une réponse qui tente de glisser un autre mode ne change rien ; aucune route ne modifie le mode.
    const question = exam.questions[0] as ExamQuestion;
    await agent
      .put(`/api/exams/${exam.id}/answers/${question.id}`)
      .send({ answerId: question.answers[0]!.id, mode: 'real', options: { timing: 'standard' } })
      .expect(204);
    expect((await agent.patch(`/api/exams/${exam.id}`).send({ mode: 'real' })).status).toBe(404);
    const resumed = await agent.get(`/api/exams/${exam.id}`);
    expect(resumed.body).toMatchObject({ mode: 'custom', options, durationSeconds: null, expiresAt: exam.expiresAt });
  });
});

describe('résultat et historique', () => {
  it('enregistre le mode et le rend dans le résultat, l’historique et la progression', async () => {
    const agent = await newLearner({ premium: true });

    // Examen réel, toutes les réponses justes : le seuil est atteint.
    const real = (await agent.post('/api/exams').send({ path: fixture.path.slug })).body;
    for (const question of real.questions as ExamQuestion[]) {
      const source = fixture.questions.find((candidate) => candidate.id === question.id)!;
      const correctText = source.answers.find((answer) => answer.isCorrect)!.text;
      const correct = question.answers.find((answer) => answer.text === correctText)!;
      await agent.put(`/api/exams/${real.id}/answers/${question.id}`).send({ answerId: correct.id }).expect(204);
    }
    const realResult = await agent.post(`/api/exams/${real.id}/finish`);
    expect(realResult.body.mode).toBe('real');
    expect(realResult.body.result).toMatchObject({ score: 4, total: 4, passThreshold: 3, thresholdReached: true });

    // Examen personnalisé, mêmes bonnes réponses : le score est donné, sans verdict sur le seuil.
    const custom = (await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { timing: 'extended', largeText: true } })).body;
    for (const question of custom.questions as ExamQuestion[]) {
      const source = fixture.questions.find((candidate) => candidate.id === question.id)!;
      const correctText = source.answers.find((answer) => answer.isCorrect)!.text;
      const correct = question.answers.find((answer) => answer.text === correctText)!;
      await agent.put(`/api/exams/${custom.id}/answers/${question.id}`).send({ answerId: correct.id }).expect(204);
    }
    const customResult = await agent.post(`/api/exams/${custom.id}/finish`);
    expect(customResult.body).toMatchObject({ mode: 'custom', options: { timing: 'extended', readAloud: false, largeText: true } });
    expect(customResult.body.result).toMatchObject({ score: 4, total: 4, thresholdReached: null });
    expect((await agent.get(`/api/exams/${custom.id}`)).body.result.thresholdReached).toBeNull();

    const history = await agent.get('/api/exams').query({ path: fixture.path.slug });
    const byId = new Map((history.body.finished as { id: string }[]).map((exam) => [exam.id, exam]));
    expect(byId.get(real.id)).toMatchObject({ mode: 'real', score: 4, thresholdReached: true });
    expect(byId.get(custom.id)).toMatchObject({ mode: 'custom', score: 4, thresholdReached: null });

    const progress = await agent.get('/api/progress').query({ path: fixture.path.slug });
    const inProgress = new Map((progress.body.exams as { id: string }[]).map((exam) => [exam.id, exam]));
    expect(inProgress.get(real.id)).toMatchObject({ mode: 'real', thresholdReached: true });
    expect(inProgress.get(custom.id)).toMatchObject({ mode: 'custom', thresholdReached: null });

    // En base : le mode et les réglages de chaque tentative.
    const rows = await prisma.examAttempt.findMany({
      where: { id: { in: [real.id, custom.id] } },
      select: { id: true, mode: true, timing: true, readAloud: true, largeText: true },
    });
    expect(rows.find((row) => row.id === real.id)).toMatchObject({ mode: 'REAL', timing: 'STANDARD', readAloud: false, largeText: false });
    expect(rows.find((row) => row.id === custom.id)).toMatchObject({ mode: 'CUSTOM', timing: 'EXTENDED', readAloud: false, largeText: true });
  });
});

describe('offre gratuite', () => {
  it('compte un examen personnalisé comme l’examen blanc gratuit', async () => {
    const agent = await newLearner();
    const before = await agent.get('/api/exams/template').query({ path: fixture.path.slug });
    expect(before.body.access).toMatchObject({ premium: false, freeExamsLeft: 1 });

    const custom = await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { timing: 'untimed', readAloud: true } });
    expect(custom.status).toBe(201);
    await agent.post(`/api/exams/${custom.body.id}/finish`).expect(200);

    const after = await agent.get('/api/exams/template').query({ path: fixture.path.slug });
    expect(after.body.access).toMatchObject({ premium: false, freeExamsLeft: 0 });
    for (const body of [{ path: fixture.path.slug }, { path: fixture.path.slug, mode: 'custom', options: { timing: 'extended' } }]) {
      const again = await agent.post('/api/exams').send(body);
      expect(again.status).toBe(403);
      expect(again.body.error.code).toBe('premium_required');
    }
  });
});

describe('lecture à voix haute', () => {
  it('lit les questions d’un examen personnalisé, même celles hors de l’offre gratuite', async () => {
    const agent = await newLearner();
    const exam = (await agent.post('/api/exams').send({ path: fixture.path.slug, mode: 'custom', options: { readAloud: true } })).body;
    expect(exam.options.readAloud).toBe(true);
    const questions = exam.questions as ExamQuestion[];

    // Sans clé Azure, seuls les extraits en cache sont servis : on dépose ceux des questions, dans l'ordre affiché.
    for (const question of questions) {
      const hash = clipHash(speechText(questionSpeech(question.statement, question.answers.map((answer) => answer.text))));
      clipHashes.push(hash);
      await prisma.speechClip.upsert({ where: { hash }, create: { hash, voice: 'test', audio: new Uint8Array(FAKE_MP3) }, update: {} });
    }

    const outsider = await newLearner();
    let lockedForOthers = 0;
    for (const question of questions) {
      const url = `/api/speech/question/${question.id}?order=${question.answers.map((answer) => answer.id).join(',')}`;
      const res = await agent.get(url);
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('audio/mpeg');
      expect(Buffer.from(res.body).equals(FAKE_MP3)).toBe(true);
      // Témoin : un autre compte gratuit, sans cet examen, n'entend que les questions de l'offre gratuite.
      if ((await outsider.get(url)).status === 403) lockedForOthers += 1;
    }
    expect(lockedForOthers).toBeGreaterThan(0);
  });
});
