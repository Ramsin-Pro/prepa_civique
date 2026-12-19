import { assertTestDatabase } from '../database.js';

// Chargé avant chaque fichier de tests d'intégration : on s'arrête net si la base n'est pas une base de test,
// même si quelqu'un lance Vitest autrement que par `npm run test:int`.
assertTestDatabase(process.env.DATABASE_URL);
