import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';
import { assertTestDatabase, databaseName, testDatabaseUrl } from './database.js';

const apiDir = resolve(import.meta.dirname, '..');

/**
 * Préparation des tests d'intégration, une fois par lancement : la base de test existe, elle a toutes les migrations,
 * et elle contient les contenus du chargement (parcours, offres) dont certains tests ont besoin.
 */
export default async function setup() {
  const envFile = resolve(apiDir, '../../.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);
  if (!process.env.DATABASE_URL) throw new Error('Tests d’intégration : DATABASE_URL est absente (.env à la racine du dépôt).');
  const url = testDatabaseUrl(process.env.DATABASE_URL);
  assertTestDatabase(url);
  const name = databaseName(url);

  // 1. Créer la base si besoin, depuis la base d'administration « postgres » du même serveur.
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const server = new pg.Client({ connectionString: admin.toString() });
  await server.connect();
  try {
    const found = await server.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (found.rowCount === 0) {
      await server.query(`CREATE DATABASE "${name.replace(/"/g, '""')}"`);
      console.log(`Base de test créée : ${name}`);
    }
  } finally {
    await server.end();
  }

  // 2. Les migrations en attente, puis le chargement des contenus quand la base est neuve.
  const env = { ...process.env, DATABASE_URL: url };
  execSync('npx prisma migrate deploy', { cwd: apiDir, env, stdio: 'pipe' });
  const database = new pg.Client({ connectionString: url });
  await database.connect();
  try {
    const paths = await database.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM paths');
    if (paths.rows[0]?.count === '0') {
      console.log('Base de test : chargement des contenus (une seule fois)…');
      execSync('npx tsx src/seed/index.ts', { cwd: apiDir, env, stdio: 'pipe' });
    }
  } finally {
    await database.end();
  }
}
