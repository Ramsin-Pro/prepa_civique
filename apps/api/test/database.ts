// Base de données des tests d'intégration : jamais celle du site de développement, jamais celle de la production.
// On reprend l'adresse du .env et on ajoute « _test » au nom de la base : prepa_civique → prepa_civique_test.

export const TEST_SUFFIX = '_test';

/** Nom de la base contenue dans une adresse PostgreSQL. */
export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
}

/** Adresse de la base de test correspondant à une adresse de base (celle du .env). */
export function testDatabaseUrl(url: string): string {
  const parsed = new URL(url);
  const name = databaseName(url);
  if (!name) throw new Error('DATABASE_URL ne contient pas de nom de base.');
  parsed.pathname = `/${name.endsWith(TEST_SUFFIX) ? name : `${name}${TEST_SUFFIX}`}`;
  return parsed.toString();
}

/**
 * Garde-fou : les tests d'intégration créent et suppriment des données. Ils refusent de tourner sur une base dont
 * le nom ne finit pas par « _test », pour ne jamais toucher la base de développement ni celle de la production.
 */
export function assertTestDatabase(url: string | undefined): asserts url is string {
  if (!url) throw new Error('Tests d’intégration : DATABASE_URL est absente.');
  const name = databaseName(url);
  if (!name.endsWith(TEST_SUFFIX)) {
    throw new Error(`Tests d’intégration refusés : la base « ${name} » n’est pas une base de test (son nom doit finir par « ${TEST_SUFFIX} »).`);
  }
}
