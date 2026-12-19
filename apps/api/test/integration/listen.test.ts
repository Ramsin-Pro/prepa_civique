import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Révision à l'écoute (R8 de l'audit UX) : la bonne réponse et sa lecture sont données sans réponse enregistrée,
// avec les mêmes droits que l'affichage, jamais pendant un examen blanc en cours, et seulement avec un compte.
// La configuration est lue au chargement : on fixe l'offre gratuite avant d'importer l'application.
process.env.FREE_QUESTIONS_PER_TOPIC = '2';
process.env.FREE_EXAMS = '1';

const { createApp } = await import('../../src/app.js');
const { prisma } = await import('../../src/db.js');
const { answerToken } = await import('../../src/questions/answer-ids.js');
const { clipHash } = await import('../../src/speech/azure.js');
const { correctionSpeech, speechText } = await import('../../src/speech/text.js');
const { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } = await import('./helpers.js');

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const created: string[] = [];
const clipHashes: string[] = [];
const FAKE_MP3 = Buffer.from('ID3-extrait-de-test');

/** Sans clé Azure, seuls les extraits déjà en cache sont servis : on dépose celui de la correction. */
async function cacheCorrection(question: (typeof fixture.questions)[number]) {
  const correct = question.answers.find((answer) => answer.isCorrect)!;
  const hash = clipHash(speechText(correctionSpeech(correct.text, question.explanation)));
  clipHashes.push(hash);
  await prisma.speechClip.upsert({ where: { hash }, create: { hash, voice: 'test', audio: new Uint8Array(FAKE_MP3) }, update: {} });
}

/** Compte gratuit connecté (cookie de session gardé). */
async function newLearner() {
  const user = await createUser();
  created.push(user.id);
  return loginAs(app, user.email);
}

/** États de révision des questions du parcours de test, toutes personnes confondues. */
const statesCount = () => prisma.visitorQuestionState.count({ where: { questionId: { in: fixture.questions.map((question) => question.id) } } });

beforeAll(async () => {
  // 5 questions de connaissance et 1 mise en situation : les 2 premières sont ouvertes gratuitement.
  fixture = await createTestPath({ knowledge: 5, situations: 1 });
  await prisma.examTemplate.create({
    data: { pathId: fixture.path.id, version: 1, knowledgeCount: 2, situationCount: 1, durationSeconds: 600, passThreshold: 2, active: true },
  });
});

afterAll(async () => {
  await deleteUsers(created);
  await prisma.speechClip.deleteMany({ where: { hash: { in: clipHashes } } });
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('sans compte', () => {
  it('refuse la bonne réponse et sa lecture : la révision à l’écoute demande un compte', async () => {
    const question = fixture.questions[0]!;
    await cacheCorrection(question);
    const reveal = await request(app).get(`/api/training/questions/${question.id}/reveal`);
    expect(reveal.status).toBe(403);
    expect(reveal.body.error.code).toBe('account_required');
    expect(JSON.stringify(reveal.body)).not.toContain(question.explanation);

    const audio = await request(app).get(`/api/speech/correction/${question.id}?ecoute=1`);
    expect(audio.status).toBe(403);
    expect(audio.body.error.code).toBe('account_required');
    expect(await statesCount()).toBe(0);
  });
});

describe('révéler la bonne réponse sans répondre', () => {
  it('donne la bonne réponse d’une question gratuite, par son identifiant opaque, sans rien enregistrer', async () => {
    const question = fixture.questions[0]!;
    const correct = question.answers.find((answer) => answer.isCorrect)!;
    const agent = await newLearner();

    const res = await agent.get(`/api/training/questions/${question.id}/reveal`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      correctAnswerId: answerToken(correct.id),
      explanation: question.explanation,
      answerSource: null,
      verifiedAt: null,
    });
    // Rien de plus que la correction : ni réponse choisie, ni prochaine révision, ni numéro en base.
    expect(JSON.stringify(res.body)).not.toContain(`"${correct.id}"`);
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(await statesCount()).toBe(0);
  });

  it('refuse une question réservée au Premium sans Premium', async () => {
    const locked = fixture.questions.at(-1)!;
    const res = await (await newLearner()).get(`/api/training/questions/${locked.id}/reveal`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('premium_required');
  });

  it('ouvre toutes les questions avec le Premium', async () => {
    const user = await createUser();
    created.push(user.id);
    await prisma.entitlement.create({ data: { userId: user.id, startsAt: new Date(), expiresAt: new Date(Date.now() + 86_400_000) } });
    const agent = await loginAs(app, user.email);

    const locked = fixture.questions.at(-1)!;
    const res = await agent.get(`/api/training/questions/${locked.id}/reveal`);
    expect(res.status).toBe(200);
    expect(res.body.correctAnswerId).toBe(answerToken(locked.answers.find((answer) => answer.isCorrect)!.id));
    expect(await statesCount()).toBe(0);
  });

  it('répond 404 pour une question inconnue', async () => {
    expect((await (await newLearner()).get('/api/training/questions/999999999/reveal')).status).toBe(404);
  });
});

describe('lire la correction en mode écoute', () => {
  it('lit la correction d’une question gratuite sans réponse, seulement avec ecoute=1', async () => {
    const question = fixture.questions[1]!;
    await cacheCorrection(question);
    const agent = await newLearner();

    expect((await agent.get(`/api/speech/correction/${question.id}`)).status).toBe(403);
    const res = await agent.get(`/api/speech/correction/${question.id}?ecoute=1`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('audio/mpeg');
    expect(Buffer.from(res.body).equals(FAKE_MP3)).toBe(true);
    expect(await statesCount()).toBe(0);
  });

  it('refuse la lecture d’une question réservée au Premium', async () => {
    const locked = fixture.questions.at(-1)!;
    await cacheCorrection(locked);
    const res = await (await newLearner()).get(`/api/speech/correction/${locked.id}?ecoute=1`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('premium_required');
  });

  it('refuse une autre valeur que ecoute=1', async () => {
    const question = fixture.questions[1]!;
    expect((await request(app).get(`/api/speech/correction/${question.id}?ecoute=oui`)).status).toBe(400);
  });
});

describe('pendant un examen blanc', () => {
  it('refuse la réponse et sa lecture tant que l’examen est en cours, les ouvre une fois terminé', async () => {
    const agent = await newLearner();
    const exam = await agent.post('/api/exams').send({ path: fixture.path.slug });
    expect(exam.status).toBe(201);
    const drawn = exam.body.questions as { id: number }[];

    for (const { id } of drawn) {
      const reveal = await agent.get(`/api/training/questions/${id}/reveal`);
      expect(reveal.status).toBe(409);
      expect(reveal.body.error.code).toBe('exam_in_progress');
      expect((await agent.get(`/api/speech/correction/${id}?ecoute=1`)).status).toBe(409);
    }
    expect(await statesCount()).toBe(0);

    // Examen terminé : ses questions, même réservées au Premium, se révèlent comme dans le résultat.
    await agent.post(`/api/exams/${exam.body.id}/finish`).expect(200);
    for (const { id } of drawn) {
      expect((await agent.get(`/api/training/questions/${id}/reveal`)).status).toBe(200);
    }
  });
});
