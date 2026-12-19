import type { Outcome } from '@/components/route-progress';
import { getJson } from './client';
import type { AnswerId, CheckResult, PublicQuestion, TrainingAccess } from './types';

// Reprise après une interruption (E08) : la série en cours est gardée sur l'appareil pendant 24 heures.
// Ce qui est gardé : les questions publiques de la série et les corrections déjà reçues, rien de personnel.
// Tout ce qui est relu est vérifié : une donnée abîmée, d'une ancienne version du site ou d'un autre compte est oubliée.

const DAY_MS = 24 * 60 * 60 * 1000;
/** Version du format gardé : à augmenter si la forme change, les séries d'avant sont alors recommencées. */
const VERSION = 2;
/** Propriétaire d'une série commencée sans compte. */
export const VISITOR_OWNER = 'visiteur';

export type Answered = Record<number, { selected: AnswerId; result: CheckResult }>;

export type SavedSeries = {
  v: typeof VERSION;
  /** Identifiant du compte qui a commencé la série, ou `VISITOR_OWNER`. */
  owner: string;
  savedAt: number;
  questions: PublicQuestion[];
  access: TrainingAccess | null;
  index: number;
  answered: Answered;
  outcomes: Outcome[];
  /** Réponse choisie à la question en cours, pas encore corrigée (envoi interrompu par une coupure). */
  pending: AnswerId | null;
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Une question telle que l'API l'envoie, avec des identifiants de réponse opaques (des chaînes). */
function isQuestion(value: unknown): value is PublicQuestion {
  return (
    isObject(value) &&
    typeof value.id === 'number' &&
    typeof value.statement === 'string' &&
    isObject(value.topic) &&
    Array.isArray(value.answers) &&
    value.answers.length > 0 &&
    value.answers.every((answer) => isObject(answer) && typeof answer.id === 'string' && typeof answer.text === 'string') &&
    Array.isArray(value.glossary)
  );
}

function isCorrection(value: unknown, question: PublicQuestion): boolean {
  if (!isObject(value) || typeof value.selected !== 'string' || !isObject(value.result)) return false;
  const result = value.result;
  return (
    typeof result.correct === 'boolean' &&
    typeof result.correctAnswerId === 'string' &&
    typeof result.explanation === 'string' &&
    Array.isArray(result.glossary) &&
    question.answers.some((answer) => answer.id === value.selected)
  );
}

/** Vérifie la forme d'une série relue ; `null` si elle n'est pas utilisable. */
export function parseSavedSeries(raw: unknown, now = Date.now()): SavedSeries | null {
  if (!isObject(raw) || raw.v !== VERSION || typeof raw.owner !== 'string') return null;
  const { savedAt, questions, index, answered, outcomes, access, pending } = raw;
  if (typeof savedAt !== 'number' || now - savedAt > DAY_MS || savedAt - now > DAY_MS) return null;
  if (!Array.isArray(questions) || questions.length === 0 || !questions.every(isQuestion)) return null;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= questions.length) return null;
  if (!isObject(answered)) return null;
  for (const [key, entry] of Object.entries(answered)) {
    const position = Number(key);
    if (!Number.isInteger(position) || position < 0 || position > index || !isCorrection(entry, questions[position]!)) return null;
  }
  if (
    !Array.isArray(outcomes) ||
    outcomes.length > questions.length ||
    !outcomes.every((item) => item === 'correct' || item === 'wrong' || item === 'skipped')
  )
    return null;
  if (access !== null && !isObject(access)) return null;
  if (pending !== null && typeof pending !== 'string') return null;
  return raw as SavedSeries;
}

/** Série gardée sous cette clé, ou `null` (absente, abîmée, trop ancienne : elle est alors effacée). */
export function readSeries(key: string): SavedSeries | null {
  try {
    const text = localStorage.getItem(key);
    if (text === null) return null;
    const saved = parseSavedSeries(JSON.parse(text));
    if (!saved) localStorage.removeItem(key);
    return saved;
  } catch {
    return null;
  }
}

export function writeSeries(key: string, series: Omit<SavedSeries, 'v'> | null) {
  try {
    if (series) localStorage.setItem(key, JSON.stringify({ v: VERSION, ...series }));
    else localStorage.removeItem(key);
  } catch {
    // stockage indisponible ou plein (navigation privée) : la série n'est simplement pas gardée
  }
}

/**
 * Une série commencée par un compte ne se reprend qu'avec ce compte : sur un appareil partagé, la personne suivante ne
 * voit pas les réponses de la précédente. Une série commencée sans compte se reprend après une connexion.
 */
export const canResume = (saved: SavedSeries, owner: string) => saved.owner === owner || saved.owner === VISITOR_OWNER;

/**
 * Propriétaire des séries gardées sur cet appareil : l'identifiant du compte connecté, ou `VISITOR_OWNER`.
 * `null` si le serveur ne répond pas (réseau coupé) : la décision est alors laissée à l'appelant.
 */
export async function currentOwner(signal?: AbortSignal, timeoutMs = 6_000): Promise<string | null> {
  try {
    const { user } = await getJson<{ user: { id: string } | null }>('/api/auth/me', { signal, timeoutMs });
    return user?.id ?? VISITOR_OWNER;
  } catch {
    return null;
  }
}
