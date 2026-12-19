import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { testDatabaseUrl } from './test/database';

// Deux groupes de tests :
// - « unit » : sans base de données ;
// - « integration » : sur une base à part, <nom du .env>_test, créée et migrée au premier lancement. Le site de
//   développement garde sa base intacte, et l'on peut lancer les tests pendant qu'on s'en sert (ou pendant Maestro).
const envFile = resolve(import.meta.dirname, '../../.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);
const testUrl = process.env.DATABASE_URL ? testDatabaseUrl(process.env.DATABASE_URL) : undefined;

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'unit', include: ['test/unit/**/*.test.ts'] },
      },
      {
        extends: true,
        test: {
          name: 'integration',
          include: ['test/integration/**/*.test.ts'],
          env: testUrl ? { DATABASE_URL: testUrl } : {},
          globalSetup: ['test/global-setup.ts'],
          setupFiles: ['test/integration/setup-guard.ts'],
        },
      },
    ],
  },
});
