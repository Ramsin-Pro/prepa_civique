import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/db.js';
import { SCENE_PLACES, loadContent, type ContentQuestion } from '../../src/seed/content.js';
import { pathContents, topics } from '../../src/seed/data.js';
import { ESSENTIALS_COUNT, ESSENTIAL_MAX_WORDS, loadSheets, wordCount, type SheetDraft } from '../../src/seed/editorial.js';
import { importQuestion, importSheet } from '../../src/seed/import.js';
import { createTestPath, createUser, deleteTestPath, deleteUsers, loginAs } from './helpers.js';

// Audit du 21/11/2026 : le lieu des mises en situation (R10) et « L'essentiel en 3 phrases » des fiches (R16).
// L'API les renvoie, et le chargement des contenus ne les réécrit jamais sur une question ou une fiche protégée.

const app = createApp();
let fixture: Awaited<ReturnType<typeof createTestPath>>;
const users: string[] = [];

const ESSENTIALS = [
  'Première phrase de l’essentiel, tirée de la fiche.',
  'Deuxième phrase de l’essentiel, tirée de la fiche.',
  'Troisième phrase de l’essentiel, tirée de la fiche.',
];

/** Mise en situation telle qu'elle est écrite dans un fichier de contenu. */
function situationFromFile(reference: string, scenePlace: ContentQuestion['scenePlace']): ContentQuestion {
  return {
    reference,
    type: 'ORIGINAL_SITUATION',
    notion: null,
    scenePlace,
    statement: 'Vous allez à la mairie pour une démarche. Que dit la loi ?',
    answers: ['Bonne réponse du fichier', 'Autre réponse 1', 'Autre réponse 2', 'Autre réponse 3'],
    explanation: 'Explication du fichier, assez longue pour être valide.',
    answerSource: null,
    difficulty: 1,
    confidence: 'high',
    reviewNote: null,
    topic: fixture.topic.slug,
  };
}

/** Fiche telle qu'elle est écrite dans un fichier de contenu. */
function sheetFromFile(slug: string, essentials: string[]): SheetDraft {
  return {
    slug,
    notion: null,
    title: 'Fiche du fichier',
    summary: 'Résumé de la fiche, tel qu’il est écrit dans le fichier.',
    essentials,
    keyPoints: ['Premier point du fichier', 'Deuxième point du fichier'],
    examples: [],
    vocabulary: [],
    sources: [{ label: 'Source de test', url: 'https://www.service-public.gouv.fr' }],
    confidence: 'high',
    reviewNote: null,
    topic: fixture.topic.slug,
    position: 1,
  };
}

beforeAll(async () => {
  fixture = await createTestPath({ knowledge: 1, situations: 1 });
  const situation = fixture.questions.find((question) => question.type === 'ORIGINAL_SITUATION')!;
  await prisma.question.update({ where: { id: situation.id }, data: { scenePlace: 'mairie', statement: 'Vous allez à la mairie. Que dit la loi ?' } });
  await prisma.examTemplate.create({
    data: { pathId: fixture.path.id, version: 1, knowledgeCount: 1, situationCount: 1, durationSeconds: 600, passThreshold: 1, active: true },
  });
  await prisma.revisionSheet.create({
    data: {
      slug: `essentiel-${fixture.suffix}`,
      topicId: fixture.topic.id,
      title: 'Fiche de test',
      summary: 'Le résumé de la fiche de test.',
      essentials: ESSENTIALS,
      keyPoints: ['Premier point', 'Deuxième point'],
      examples: [],
      vocabulary: [],
      sources: [{ label: 'Source', url: 'https://www.service-public.gouv.fr' }],
      status: 'PUBLISHED',
    },
  });
});

afterAll(async () => {
  await deleteUsers(users);
  await deleteTestPath(fixture);
  await prisma.$disconnect();
});

describe('lieu des mises en situation (R10)', () => {
  it('est renvoyé par l’entraînement pour une mise en situation, jamais pour une autre question', async () => {
    const res = await request(app).get('/api/training/questions').query({ path: fixture.path.slug, topic: fixture.topic.slug });
    expect(res.status).toBe(200);
    const questions = res.body.questions as { type: string; scenePlace: string | null }[];
    expect(questions).toHaveLength(2);
    expect(questions.find((question) => question.type === 'ORIGINAL_SITUATION')?.scenePlace).toBe('mairie');
    expect(questions.find((question) => question.type === 'ORIGINAL_KNOWLEDGE')?.scenePlace).toBeNull();
  });

  it('est renvoyé par l’examen blanc, sans rien de la correction', async () => {
    const user = await createUser();
    users.push(user.id);
    const agent = await loginAs(app, user.email);
    const start = await agent.post('/api/exams').send({ path: fixture.path.slug });
    expect(start.status).toBe(201);
    const situation = (start.body.questions as { type: string; scenePlace: string | null }[]).find((question) => question.type === 'ORIGINAL_SITUATION');
    expect(situation?.scenePlace).toBe('mairie');
    expect(JSON.stringify(start.body)).not.toContain('explanation');
  });

  it('se choisit dans le back-office, dans la liste fermée, et renvoie une question publiée en relecture', async () => {
    const editor = await createUser('EDITOR');
    users.push(editor.id);
    const agent = await loginAs(app, editor.email);
    const situation = fixture.questions.find((question) => question.type === 'ORIGINAL_SITUATION')!;
    const { version } = await prisma.question.findUniqueOrThrow({ where: { id: situation.id }, select: { version: true } });

    const unknown = await agent.patch(`/api/admin/questions/${situation.id}`).send({ version, scenePlace: 'plage' });
    expect(unknown.status).toBe(400);

    const saved = await agent.patch(`/api/admin/questions/${situation.id}`).send({ version, scenePlace: 'ecole' });
    expect(saved.status).toBe(200);
    expect(saved.body.status).toBe('IN_REVIEW');
    const after = await prisma.question.findUniqueOrThrow({ where: { id: situation.id }, select: { scenePlace: true, version: true } });
    expect(after.scenePlace).toBe('ecole');

    // Retour à l'état de départ pour les autres tests du fichier.
    await prisma.question.update({ where: { id: situation.id }, data: { scenePlace: 'mairie', status: 'PUBLISHED', lastEditedById: null } });
  });
});

describe('« L’essentiel en 3 phrases » des fiches (R16)', () => {
  it('est renvoyé par la fiche, dans l’ordre, avec le résumé', async () => {
    const res = await request(app).get(`/api/sheets/essentiel-${fixture.suffix}`);
    expect(res.status).toBe(200);
    expect(res.body.essentials).toEqual(ESSENTIALS);
    expect(res.body.summary).toBe('Le résumé de la fiche de test.');
  });
});

describe('fichiers de contenu', () => {
  it('chaque mise en situation a un lieu choisi dans la liste fermée, ou aucun lieu écrit explicitement', () => {
    const situations = new Map<string, ContentQuestion>();
    for (const entry of pathContents) {
      for (const question of loadContent(entry.dir, topics).questions) {
        if (question.type === 'ORIGINAL_SITUATION') situations.set(question.reference, question);
      }
    }
    expect(situations.size).toBe(30);
    for (const situation of situations.values()) {
      expect(situation.scenePlace, situation.reference).not.toBeUndefined();
      if (situation.scenePlace !== null) expect(SCENE_PLACES).toContain(situation.scenePlace);
    }
  });

  it('chaque fiche a 3 phrases de l’essentiel, de 20 mots au plus', () => {
    const { sheets, problems } = loadSheets(new Set(topics.map((topic) => topic.slug)));
    expect(sheets).toHaveLength(14);
    expect(problems.filter((problem) => problem.includes('essentiel'))).toEqual([]);
    for (const sheet of sheets) {
      expect(sheet.essentials, sheet.slug).toHaveLength(ESSENTIALS_COUNT);
      for (const sentence of sheet.essentials) expect(wordCount(sentence), sentence).toBeLessThanOrEqual(ESSENTIAL_MAX_WORDS);
    }
  });
});

describe('chargement des contenus : questions et fiches protégées', () => {
  it('ne réécrit pas le lieu d’une question validée ou retouchée, mais complète un brouillon à relire', async () => {
    const reference = `TST-${fixture.suffix.slice(0, 4).toUpperCase()}-001`;
    const context = { pathId: fixture.path.id, topicId: fixture.topic.id, officialSourceId: null, answerSourceId: null };

    // Première importation : la question est créée à relire, avec le lieu du fichier.
    const created = await importQuestion(situationFromFile(reference, 'rue'), context);
    expect(created.outcome).toBe('created');
    expect((await prisma.question.findUniqueOrThrow({ where: { id: created.id } })).scenePlace).toBe('rue');

    // Brouillon à relire, jamais retouché : le fichier fait foi.
    const updated = await importQuestion(situationFromFile(reference, 'transports'), context);
    expect(updated.outcome).toBe('updated');
    expect((await prisma.question.findUniqueOrThrow({ where: { id: created.id } })).scenePlace).toBe('transports');

    // Validée par l'équipe : le fichier ne la réécrit plus, ni son lieu ni son énoncé.
    await prisma.question.update({ where: { id: created.id }, data: { status: 'PUBLISHED', scenePlace: 'mairie', statement: 'Énoncé relu par l’équipe.' } });
    const kept = await importQuestion(situationFromFile(reference, 'rue'), context);
    expect(kept.outcome).toBe('protected');
    const published = await prisma.question.findUniqueOrThrow({ where: { id: created.id } });
    expect(published.scenePlace).toBe('mairie');
    expect(published.statement).toBe('Énoncé relu par l’équipe.');

    // Retouchée dans le back-office, même encore à relire : protégée aussi.
    const editor = await createUser('EDITOR');
    users.push(editor.id);
    await prisma.question.update({ where: { id: created.id }, data: { status: 'IN_REVIEW', lastEditedById: editor.id } });
    expect((await importQuestion(situationFromFile(reference, 'rue'), context)).outcome).toBe('protected');
    expect((await prisma.question.findUniqueOrThrow({ where: { id: created.id } })).scenePlace).toBe('mairie');
  });

  it('ne garde jamais de lieu pour une question qui n’est pas une mise en situation', async () => {
    const reference = `TST-${fixture.suffix.slice(0, 4).toUpperCase()}-002`;
    const knowledge = { ...situationFromFile(reference, 'ecole'), type: 'ORIGINAL_KNOWLEDGE' as const };
    const { id } = await importQuestion(knowledge, { pathId: fixture.path.id, topicId: fixture.topic.id, officialSourceId: null, answerSourceId: null });
    expect((await prisma.question.findUniqueOrThrow({ where: { id } })).scenePlace).toBeNull();
  });

  it('ne réécrit pas les phrases de l’essentiel d’une fiche validée, mais les importe pour une fiche à relire', async () => {
    const slug = `import-${fixture.suffix}`;
    expect(await importSheet(sheetFromFile(slug, ESSENTIALS), fixture.topic.id)).toBe('imported');
    expect((await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).essentials).toEqual(ESSENTIALS);

    const reviewed = ['Phrase relue par l’équipe, une.', 'Phrase relue par l’équipe, deux.', 'Phrase relue par l’équipe, trois.'];
    await prisma.revisionSheet.update({ where: { slug }, data: { status: 'PUBLISHED', essentials: reviewed } });
    expect(await importSheet(sheetFromFile(slug, ESSENTIALS), fixture.topic.id)).toBe('protected');
    expect((await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).essentials).toEqual(reviewed);
  });

  // Champs ajoutés après la relecture (R10, R16) : ils complètent un contenu validé qui ne les a pas encore,
  // sans jamais remplacer une valeur présente ni toucher un contenu retouché dans le back-office.
  it('donne son lieu à une mise en situation validée qui n’en a pas, sans jamais en remplacer un', async () => {
    const reference = `TST-${fixture.suffix.slice(0, 4).toUpperCase()}-003`;
    const context = { pathId: fixture.path.id, topicId: fixture.topic.id, officialSourceId: null, answerSourceId: null };
    const { id } = await importQuestion(situationFromFile(reference, null), context);
    await prisma.question.update({ where: { id }, data: { status: 'PUBLISHED', statement: 'Énoncé relu par l’équipe.' } });

    expect((await importQuestion(situationFromFile(reference, 'logement'), context)).outcome).toBe('completed');
    const completed = await prisma.question.findUniqueOrThrow({ where: { id } });
    expect(completed).toMatchObject({ scenePlace: 'logement', status: 'PUBLISHED', statement: 'Énoncé relu par l’équipe.' });

    // Le lieu est maintenant présent : un autre lieu du fichier ne le remplace pas.
    expect((await importQuestion(situationFromFile(reference, 'rue'), context)).outcome).toBe('protected');
    expect((await prisma.question.findUniqueOrThrow({ where: { id } })).scenePlace).toBe('logement');

    // Retouchée dans le back-office, lieu retiré exprès : le fichier ne le remet pas.
    const editor = await createUser('EDITOR');
    users.push(editor.id);
    await prisma.question.update({ where: { id }, data: { scenePlace: null, lastEditedById: editor.id } });
    expect((await importQuestion(situationFromFile(reference, 'logement'), context)).outcome).toBe('protected');
    expect((await prisma.question.findUniqueOrThrow({ where: { id } })).scenePlace).toBeNull();
  });

  it('complète « L’essentiel » et « Retenez » d’une fiche validée qui ne les a pas, sans changer son statut ni son texte', async () => {
    const slug = `complement-${fixture.suffix}`;
    const memo = 'Repère du fichier, assez long pour être valide.';
    await importSheet(sheetFromFile(slug, []), fixture.topic.id);
    await prisma.revisionSheet.update({ where: { slug }, data: { status: 'PUBLISHED', summary: 'Résumé relu par l’équipe.' } });

    expect(await importSheet({ ...sheetFromFile(slug, ESSENTIALS), memoryTip: memo }, fixture.topic.id)).toBe('completed');
    expect(await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).toMatchObject({
      status: 'PUBLISHED',
      summary: 'Résumé relu par l’équipe.',
      essentials: ESSENTIALS,
      memoryTip: memo,
    });

    // Déjà présents : le fichier ne les remplace pas.
    expect(await importSheet({ ...sheetFromFile(slug, ['Autre phrase du fichier, une.']), memoryTip: 'Autre repère du fichier.' }, fixture.topic.id)).toBe(
      'protected',
    );
    expect((await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).memoryTip).toBe(memo);
  });

  it('ne complète pas une fiche retouchée dans le back-office', async () => {
    const slug = `retouchee-${fixture.suffix}`;
    await importSheet(sheetFromFile(slug, []), fixture.topic.id);
    const sheet = await prisma.revisionSheet.update({ where: { slug }, data: { status: 'PUBLISHED' } });
    await prisma.auditLog.create({ data: { actorId: null, action: 'sheet.edit', entity: 'sheet', entityId: String(sheet.id), details: {} } });

    expect(await importSheet({ ...sheetFromFile(slug, ESSENTIALS), memoryTip: 'Repère du fichier, assez long.' }, fixture.topic.id)).toBe('protected');
    expect(await prisma.revisionSheet.findUniqueOrThrow({ where: { slug } })).toMatchObject({ essentials: [], memoryTip: null });
    await prisma.auditLog.deleteMany({ where: { entity: 'sheet', entityId: String(sheet.id) } });
  });

  it('renvoie le repère « Retenez » d’une fiche publiée', async () => {
    await prisma.revisionSheet.update({ where: { slug: `essentiel-${fixture.suffix}` }, data: { memoryTip: 'Un repère pour mémoriser.' } });
    const res = await request(app).get(`/api/sheets/essentiel-${fixture.suffix}`);
    expect(res.status).toBe(200);
    expect(res.body.memoryTip).toBe('Un repère pour mémoriser.');
  });
});
