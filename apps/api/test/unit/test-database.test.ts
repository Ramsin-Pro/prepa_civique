import { describe, expect, it } from 'vitest';
import { assertTestDatabase, testDatabaseUrl } from '../database.js';

describe('base des tests d’intégration', () => {
  it('ajoute « _test » au nom de la base du .env', () => {
    expect(testDatabaseUrl('postgresql://u:p@localhost:5433/prepa_civique')).toBe('postgresql://u:p@localhost:5433/prepa_civique_test');
    expect(testDatabaseUrl('postgresql://u:p@localhost:5433/prepa_civique?schema=public')).toBe(
      'postgresql://u:p@localhost:5433/prepa_civique_test?schema=public',
    );
  });

  it('ne double pas le suffixe', () => {
    expect(testDatabaseUrl('postgresql://u:p@db/prepa_civique_test')).toBe('postgresql://u:p@db/prepa_civique_test');
  });

  it('refuse toute base qui n’est pas une base de test', () => {
    expect(() => assertTestDatabase('postgresql://u:p@db/prepa_civique')).toThrow(/pas une base de test/);
    expect(() => assertTestDatabase('postgresql://u:p@railway.internal:5432/railway')).toThrow(/pas une base de test/);
    expect(() => assertTestDatabase(undefined)).toThrow(/absente/);
    expect(() => assertTestDatabase('postgresql://u:p@db/prepa_civique_test')).not.toThrow();
  });
});
