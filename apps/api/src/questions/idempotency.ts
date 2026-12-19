import { z } from 'zod';

// Réponses d'entraînement renvoyées après une coupure de connexion : le site joint à chaque réponse un en-tête
// « Idempotency-Key », le même d'un essai à l'autre. Une clé déjà vue pour le même apprenant et la même question rend le
// résultat du premier envoi, sans rien enregistrer de nouveau, même plusieurs minutes plus tard (en plus de la règle des
// 60 s de questions/progress.ts, qui couvre les envois sans clé).
// Gardé en mémoire, pour une durée limitée et un nombre limité de clés : une API redémarrée oublie les clés, la règle des
// 60 s prend alors le relais. Avec plusieurs instances de l'API, chaque instance a sa propre mémoire.

/** Clé envoyée par le site (UUID en pratique) : courte, caractères simples. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9_.:-]{8,128}$/, 'L’en-tête Idempotency-Key est invalide (8 à 128 caractères simples).');

/** Durée pendant laquelle une clé est reconnue : bien plus qu'une longue coupure de connexion. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** Au-delà, les clés les plus anciennes sont oubliées : la mémoire reste bornée. */
const MAX_KEYS = 50_000;

type Entry<T> = { result: Promise<T>; expiresAt: number };
const entries = new Map<string, Entry<unknown>>();

/**
 * Exécute `run` une seule fois par clé : les envois suivants (même simultanés) reçoivent le même résultat. Un échec
 * n'est pas gardé : la réponse pourra être renvoyée. Sans clé, `run` s'exécute normalement.
 */
export async function once<T>(scope: string, key: string | undefined, run: () => Promise<T>, now = Date.now()): Promise<{ result: T; replay: boolean }> {
  if (!key) return { result: await run(), replay: false };
  const id = `${scope}|${key}`;
  const existing = entries.get(id);
  if (existing && existing.expiresAt > now) return { result: (await existing.result) as T, replay: true };

  const result = run();
  entries.delete(id);
  entries.set(id, { result, expiresAt: now + IDEMPOTENCY_TTL_MS });
  prune(now);
  try {
    return { result: await result, replay: false };
  } catch (error) {
    entries.delete(id);
    throw error;
  }
}

function prune(now: number) {
  // La Map garde l'ordre d'insertion : les premières entrées sont les plus anciennes.
  for (const [id, entry] of entries) {
    if (entries.size <= MAX_KEYS && entry.expiresAt > now) break;
    entries.delete(id);
  }
}

/** Pour les tests. */
export function clearIdempotencyKeys() {
  entries.clear();
}
