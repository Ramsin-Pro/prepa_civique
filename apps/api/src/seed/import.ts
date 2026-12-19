import { audit } from '../audit.js';
import { prisma } from '../db.js';
import { answersForInsert, type ContentQuestion } from './content.js';
import type { SheetDraft } from './editorial.js';

// Écriture d'une question et d'une fiche des fichiers de contenu, avec la règle de protection du chargement :
// ce que l'équipe a validé ou modifié dans le back-office n'est jamais réécrit. Séparé de index.ts (qui s'exécute
// dès son import) pour que les tests d'intégration vérifient cette règle sur une seule question ou une seule fiche.

export const DRAFT_AUTHOR = 'Brouillon rédigé avec assistance, à valider par l’équipe éditoriale';
export const EDITABLE_STATUSES = new Set(['DRAFT', 'IN_REVIEW']);

export type QuestionImport = { id: number; outcome: 'created' | 'updated' | 'protected' | 'completed' };

/**
 * Écrit une question du fichier et la rattache au parcours. Une question validée, publiée ou retouchée dans le
 * back-office n'est jamais réécrite, aucun de ses champs (lieu de la scène compris) : elle est seulement rattachée.
 * Seule exception, le lieu d'une mise en situation (R10), ajouté après la relecture de beaucoup de questions : une
 * question protégée qui n'en a pas encore, et que personne n'a retouchée dans le back-office, reçoit celui du fichier
 * (« completed »). Un lieu déjà présent n'est jamais remplacé.
 */
export async function importQuestion(
  question: ContentQuestion,
  // officialSourceId : la liste officielle du parcours, source de l'énoncé d'une question officielle seulement.
  context: { pathId: number; topicId: number; officialSourceId: number | null; answerSourceId: number | null },
): Promise<QuestionImport> {
  const { pathId } = context;
  const existing = await prisma.question.findUnique({
    where: { reference: question.reference },
    select: { id: true, status: true, lastEditedById: true, type: true, scenePlace: true, _count: { select: { versions: true } } },
  });
  // Retouchée dans le back-office : dernier éditeur connu, ou au moins une version gardée dans l'historique. L'historique
  // reste quand le compte de l'éditeur est supprimé (lastEditedById repasse alors à vide).
  const editedInBackOffice = existing !== null && (existing.lastEditedById !== null || existing._count.versions > 0);
  if (existing && (!EDITABLE_STATUSES.has(existing.status) || editedInBackOffice)) {
    await prisma.questionPath.upsert({
      where: { questionId_pathId: { questionId: existing.id, pathId } },
      create: { questionId: existing.id, pathId },
      update: {},
    });
    const missingPlace = !editedInBackOffice && existing.type === 'ORIGINAL_SITUATION' && existing.scenePlace === null && question.scenePlace;
    if (missingPlace) {
      // Filtre sur le lieu vide : jamais d'écrasement, même si un autre chargement passe en même temps.
      const { count } = await prisma.question.updateMany({ where: { id: existing.id, scenePlace: null }, data: { scenePlace: question.scenePlace } });
      if (count > 0) {
        // Ajout visible sans nouvelle relecture : noté au journal pour que l'équipe le retrouve.
        await audit(null, 'question.complete', 'question', existing.id, { fields: ['scenePlace'], source: 'chargement' });
        return { id: existing.id, outcome: 'completed' };
      }
    }
    return { id: existing.id, outcome: 'protected' };
  }

  const fields = {
    type: question.type,
    status: 'IN_REVIEW' as const,
    statement: question.statement,
    explanation: question.explanation,
    difficulty: question.difficulty,
    notion: question.notion ?? null,
    // Le lieu ne vaut que pour une mise en situation (R10).
    scenePlace: question.type === 'ORIGINAL_SITUATION' ? (question.scenePlace ?? null) : null,
    topicId: context.topicId,
    statementSourceId: question.type === 'OFFICIAL_KNOWLEDGE' ? context.officialSourceId : null,
    answerSourceId: context.answerSourceId,
    author: DRAFT_AUTHOR,
    draftConfidence: question.confidence,
    reviewNote: question.reviewNote ?? null,
    verifiedAt: null,
  };

  const id = await prisma.$transaction(async (tx) => {
    const { id } = await tx.question.upsert({
      where: { reference: question.reference },
      create: { reference: question.reference, ...fields },
      update: fields,
      select: { id: true },
    });
    // Les réponses d'un brouillon sont remplacées, sauf si une tentative d'examen les référence encore.
    // Elles sont enregistrées dans un ordre mélangé : la bonne réponse, la première du fichier, n'a ni la
    // première position ni le plus petit numéro.
    const answers = answersForInsert(question.answers);
    const inUse = await tx.examAttemptQuestion.count({ where: { questionId: id } });
    if (inUse > 0) {
      // Les lignes gardent leur numéro, et chacune garde son texte s'il est toujours dans le fichier :
      // les réponses déjà données aux examens gardent leur sens. Les textes nouveaux prennent les lignes restantes.
      const rows = await tx.answer.findMany({ where: { questionId: id }, orderBy: { position: 'asc' }, select: { id: true, text: true } });
      const kept = new Map<number, (typeof answers)[number]>();
      for (const row of rows) {
        const index = answers.findIndex((answer) => answer.text === row.text);
        if (index >= 0) kept.set(row.id, answers.splice(index, 1)[0]!);
      }
      for (const row of rows) {
        await tx.answer.update({ where: { id: row.id }, data: kept.get(row.id) ?? answers.shift() ?? { text: '', isCorrect: false } });
      }
    } else {
      await tx.answer.deleteMany({ where: { questionId: id } });
      await tx.answer.createMany({
        data: answers.map((answer, index) => ({ questionId: id, ...answer, position: index + 1 })),
      });
    }
    await tx.questionPath.upsert({
      where: { questionId_pathId: { questionId: id, pathId } },
      create: { questionId: id, pathId },
      update: {},
    });
    return id;
  });
  return { id, outcome: existing ? 'updated' : 'created' };
}

/**
 * Importe une fiche « à relire ». Une fiche validée, publiée ou retouchée dans le back-office (journal « sheet.edit »)
 * n'est jamais réécrite, ni son résumé, ni ses phrases de « L'essentiel ».
 * Seule exception, les deux champs ajoutés après la relecture des fiches (R16) : une fiche validée que personne n'a
 * retouchée dans le back-office reçoit « L'essentiel » et le repère « Retenez » du fichier s'ils sont encore vides
 * (« completed »), sans changer de statut. Une fois relus ou modifiés dans le back-office, ils ne sont plus touchés.
 */
export async function importSheet(
  { topic: _topic, confidence, reviewNote, ...sheet }: SheetDraft,
  topicId: number,
): Promise<'imported' | 'protected' | 'completed'> {
  const existing = await prisma.revisionSheet.findUnique({
    where: { slug: sheet.slug },
    select: { id: true, status: true, essentials: true, memoryTip: true },
  });
  const editedInBackOffice =
    existing && (await prisma.auditLog.count({ where: { entity: 'sheet', entityId: String(existing.id), action: 'sheet.edit' } })) > 0;
  if (existing && (!EDITABLE_STATUSES.has(existing.status) || editedInBackOffice)) {
    if (editedInBackOffice) return 'protected';
    // Chaque champ n'est écrit que s'il est encore vide au moment de l'écriture : une saisie faite entre-temps dans le
    // back-office n'est jamais écrasée, même si un autre chargement passe en même temps. Relancer ne change plus rien.
    let completed = 0;
    if (existing.essentials.length === 0 && sheet.essentials.length > 0) {
      completed += (
        await prisma.revisionSheet.updateMany({ where: { id: existing.id, essentials: { isEmpty: true } }, data: { essentials: sheet.essentials } })
      ).count;
    }
    if (existing.memoryTip === null && sheet.memoryTip) {
      completed += (await prisma.revisionSheet.updateMany({ where: { id: existing.id, memoryTip: null }, data: { memoryTip: sheet.memoryTip } })).count;
    }
    if (completed === 0) return 'protected';
    await audit(null, 'sheet.complete', 'sheet', existing.id, { status: existing.status, source: 'chargement' });
    return 'completed';
  }
  const data = {
    ...sheet,
    notion: sheet.notion ?? null,
    topicId,
    status: 'IN_REVIEW' as const,
    draftConfidence: confidence,
    reviewNote: reviewNote ?? null,
  };
  await prisma.revisionSheet.upsert({ where: { slug: sheet.slug }, create: data, update: data });
  return 'imported';
}
