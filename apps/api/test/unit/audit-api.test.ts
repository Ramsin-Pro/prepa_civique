import express, { type Request, type Response } from 'express';
import Stripe from 'stripe';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler, noStoreByDefault } from '../../src/app.js';
import { Prisma } from '../../src/generated/prisma/client.js';
import { HttpError } from '../../src/http/errors.js';
import { idParam } from '../../src/http/params.js';
import { limiter } from '../../src/http/rate-limit.js';
import { allowSend } from '../../src/http/throttle.js';
import { oneLine } from '../../src/organizations/service.js';
import { trialUsedBefore } from '../../src/premium/access.js';

// Audit de sécurité et de robustesse de l'API (21/11/2026) : erreurs techniques traduites en réponses claires, cookie
// « essai » falsifié, limites d'envoi d'emails par destinataire, adresse du visiteur relayée par le site.

/** Application minimale qui lève l'erreur donnée, servie par le gestionnaire d'erreurs de l'API. */
function failingApp(error: unknown) {
  const app = express();
  app.get('/', (req) => {
    (req as unknown as { log: { error: () => void } }).log = { error: () => undefined };
    throw error;
  });
  app.use(errorHandler);
  return app;
}

const prismaError = (code: string) => new Prisma.PrismaClientKnownRequestError('Erreur de test', { code, clientVersion: 'test' });

describe('gestionnaire d’erreurs', () => {
  it('répond « service indisponible » (503) quand la base ne répond pas, sans détail technique', async () => {
    for (const code of ['P1001', 'P1017', 'P2024']) {
      const res = await request(failingApp(prismaError(code))).get('/');
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('service_unavailable');
      expect(JSON.stringify(res.body)).not.toContain('Erreur de test');
    }
  });

  it('traduit un conflit d’écriture (409) et une ligne disparue (404)', async () => {
    expect((await request(failingApp(prismaError('P2002'))).get('/')).status).toBe(409);
    expect((await request(failingApp(prismaError('P2034'))).get('/')).body.error.code).toBe('retry');
    expect((await request(failingApp(prismaError('P2025'))).get('/')).status).toBe(404);
  });

  it('répond 503 quand Stripe ne répond pas', async () => {
    const res = await request(failingApp(new Stripe.errors.StripeConnectionError({ message: 'réseau coupé' }))).get('/');
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('payment_unavailable');
    expect(JSON.stringify(res.body)).not.toContain('réseau coupé');
  });

  it('garde un 500 générique pour une erreur inattendue, et le message d’une erreur métier', async () => {
    const unexpected = await request(failingApp(new Error('secret interne'))).get('/');
    expect(unexpected.status).toBe(500);
    expect(JSON.stringify(unexpected.body)).not.toContain('secret interne');
    const business = await request(failingApp(new HttpError(409, 'deja', 'Déjà fait.'))).get('/');
    expect(business.body).toEqual({ error: { code: 'deja', message: 'Déjà fait.' } });
  });
});

describe('cookie « essai » falsifié', () => {
  const used = (value: unknown) => trialUsedBefore({ cookies: { essai: value } } as unknown as Request);

  it('ne compte que des entiers de 1 à 4 chiffres', () => {
    expect(used('12')).toBe(12);
    expect(used('0040')).toBe(40);
    expect(used('9999')).toBe(9999);
  });

  it('ignore les valeurs négatives, décimales, trop grandes, non numériques ou JSON', () => {
    for (const value of ['-5', '1.5', '1e3', '10000', 'abc', '', ' 12', '0x10', 'Infinity', ['12'], { a: 1 }, 12, undefined]) {
      expect(used(value)).toBe(0);
    }
  });
});

describe('limite d’envois par destinataire', () => {
  it('refuse au-delà du maximum sur la période, puis accepte à nouveau', () => {
    const key = `test-${Math.random()}`;
    const start = 1_000_000;
    expect([1, 2, 3, 4].map((offset) => allowSend(key, 3, 60_000, start + offset))).toEqual([true, true, true, false]);
    expect(allowSend(key, 3, 60_000, start + 60_002)).toBe(true);
  });

  it('compte chaque destinataire à part', () => {
    expect(allowSend(`a-${Math.random()}`, 1, 60_000)).toBe(true);
    expect(allowSend(`b-${Math.random()}`, 1, 60_000)).toBe(true);
  });
});

describe('validation des entrées', () => {
  it('refuse un identifiant hors des entiers de la base (au lieu d’une erreur 500)', () => {
    expect(idParam.safeParse('2147483647').success).toBe(true);
    expect(idParam.safeParse('2147483648').success).toBe(false);
    expect(idParam.safeParse('99999999999').success).toBe(false);
  });

  it('refuse un saut de ligne dans le nom d’une structure (repris dans l’objet des emails)', () => {
    const name = oneLine(2, 120);
    expect(name.safeParse('Association Entraide').success).toBe(true);
    expect(name.safeParse('Asso\nBcc: x@exemple.test').success).toBe(false);
    expect(name.safeParse('Asso\r').data).toBe('Asso');
    expect(name.safeParse('Asso\u0000test').success).toBe(false);
  });
});

describe('adresse du visiteur relayée par le site', () => {
  it('ignore une adresse qui n’est pas une vraie adresse IP, même avec le bon secret', async () => {
    const secret = 's'.repeat(32);
    vi.resetModules();
    vi.doMock('../../src/config.js', () => ({ config: { proxySecret: secret } }));
    const { clientIpFromTrustedProxy } = await import('../../src/http/client-ip.js');
    const ipFor = (ip: string) => {
      const headers: Record<string, string> = { 'x-repere-proxy': secret, 'x-repere-client-ip': ip };
      const req = { ip: '10.0.0.1', get: (name: string) => headers[name.toLowerCase()] } as unknown as Request;
      clientIpFromTrustedProxy(req, {} as Response, () => undefined);
      return req.ip;
    };
    expect(ipFor('203.0.113.7')).toBe('203.0.113.7');
    expect(ipFor('2001:db8::1')).toBe('2001:db8::1');
    for (const invalid of ['::::', '1.2.3.4.5', '999.1.1.1', 'abc']) expect(ipFor(invalid)).toBe('10.0.0.1');
    vi.doUnmock('../../src/config.js');
  });
});

describe('refus des limites de requêtes', () => {
  it('répond en JSON français, statut 429, avec Retry-After', async () => {
    const app = express();
    app.use(limiter({ windowMs: 60_000, limit: 1 }));
    app.get('/', (_req, res) => {
      res.json({ ok: true });
    });
    expect((await request(app).get('/')).status).toBe(200);
    const refused = await request(app).get('/');
    expect(refused.status).toBe(429);
    expect(refused.body).toEqual({ error: { code: 'too_many_requests', message: 'Trop de demandes. Réessayez dans quelques minutes.' } });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('cache des réponses de l’API', () => {
  it('interdit le cache par défaut, et garde la politique choisie par une route (extraits audio)', async () => {
    const app = express();
    app.use(noStoreByDefault);
    app.get('/donnees', (_req, res) => {
      res.json({ ok: true });
    });
    app.get('/extrait', (_req, res) => {
      res.set('Cache-Control', 'public, max-age=3600');
      res.type('audio/mpeg').send(Buffer.from('mp3'));
    });
    expect((await request(app).get('/donnees')).headers['cache-control']).toBe('no-store');
    expect((await request(app).get('/extrait')).headers['cache-control']).toBe('public, max-age=3600');
  });
});
