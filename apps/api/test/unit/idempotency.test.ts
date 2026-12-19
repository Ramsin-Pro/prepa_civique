import { beforeEach, describe, expect, it } from 'vitest';
import { IDEMPOTENCY_TTL_MS, clearIdempotencyKeys, idempotencyKeySchema, once } from '../../src/questions/idempotency.js';

// Clé Idempotency-Key des réponses d'entraînement : une seule exécution par clé, pendant une durée limitée.

beforeEach(() => clearIdempotencyKeys());

describe('clé Idempotency-Key', () => {
  it('n’exécute qu’une fois par clé, même pour des envois simultanés', async () => {
    let runs = 0;
    const run = async () => ++runs;
    const [a, b] = await Promise.all([once('q1', 'cle-0001-test', run), once('q1', 'cle-0001-test', run)]);
    expect(runs).toBe(1);
    expect([a, b]).toEqual([
      { result: 1, replay: false },
      { result: 1, replay: true },
    ]);
    // Même clé pour une autre question, ou sans clé : exécution normale.
    expect((await once('q2', 'cle-0001-test', run)).result).toBe(2);
    expect((await once('q1', undefined, run)).result).toBe(3);
  });

  it('oublie la clé après sa durée, et ne garde pas un échec', async () => {
    const now = Date.now();
    let runs = 0;
    await once('q', 'cle-0002-test', async () => ++runs, now);
    expect((await once('q', 'cle-0002-test', async () => ++runs, now + IDEMPOTENCY_TTL_MS + 1)).replay).toBe(false);
    expect(runs).toBe(2);

    await expect(once('q', 'cle-0003-test', async () => Promise.reject(new Error('base indisponible')))).rejects.toThrow();
    expect((await once('q', 'cle-0003-test', async () => 'ok')).result).toBe('ok');
  });

  it('borne la longueur et les caractères de la clé', () => {
    expect(idempotencyKeySchema.safeParse('3f2b8c1e-7d4a-4b9e-a1f0-123456789abc').success).toBe(true);
    for (const bad of ['court', 'x'.repeat(129), 'avec espace dedans', 'accentué-éé-123']) {
      expect(idempotencyKeySchema.safeParse(bad).success).toBe(false);
    }
  });
});
