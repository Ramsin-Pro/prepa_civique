import { describe, expect, it } from 'vitest';
import { isLocalDatabase, seedTarget } from '../../src/seed/guard.js';

// Garde-fou du chargement des données : jamais de comptes de démonstration (mot de passe connu, Premium, places
// gratuites) dans la base de production, même lancé depuis un poste de développement avec l'adresse de cette base.

const LOCAL = 'postgresql://prepa:secret@localhost:5433/prepa_civique';
const DOCKER = 'postgresql://prepa:secret@db:5432/prepa_civique';
const REMOTE = 'postgresql://postgres:secret@monorail.proxy.rlwy.net:41234/railway';

describe('chargement des données', () => {
  it('reconnaît une base locale (poste ou docker-compose)', () => {
    expect(isLocalDatabase(LOCAL)).toBe(true);
    expect(isLocalDatabase(DOCKER)).toBe(true);
    expect(isLocalDatabase(REMOTE)).toBe(false);
    expect(isLocalDatabase('pas une adresse')).toBe(false);
    expect(isLocalDatabase(undefined)).toBe(false);
  });

  it('charge tout, démonstration comprise, en développement sur une base locale', () => {
    expect(seedTarget({ nodeEnv: 'development', databaseUrl: LOCAL, argv: [] })).toEqual({ allowed: true, demoData: true });
    expect(seedTarget({ nodeEnv: undefined, databaseUrl: DOCKER, argv: [] })).toEqual({ allowed: true, demoData: true });
  });

  it('refuse une base distante sans --allow-production, même avec NODE_ENV=development', () => {
    expect(seedTarget({ nodeEnv: 'development', databaseUrl: REMOTE, argv: [] })).toMatchObject({ allowed: false });
    expect(seedTarget({ nodeEnv: 'development', databaseUrl: REMOTE, argv: ['--allow-production'] })).toEqual({ allowed: true, demoData: false });
  });

  it('refuse NODE_ENV=production sans --allow-production, et ne crée jamais la démonstration', () => {
    expect(seedTarget({ nodeEnv: 'production', databaseUrl: LOCAL, argv: [] })).toMatchObject({ allowed: false });
    expect(seedTarget({ nodeEnv: 'production', databaseUrl: REMOTE, argv: ['node', 'seed', '--allow-production'] })).toEqual({
      allowed: true,
      demoData: false,
    });
    expect(seedTarget({ nodeEnv: 'production', databaseUrl: LOCAL, argv: ['--allow-production'] })).toEqual({ allowed: true, demoData: false });
  });
});
