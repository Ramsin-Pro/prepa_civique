import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './config.js';
import { PrismaClient } from './generated/prisma/client.js';

// Connexions à PostgreSQL. Sans délai, une base qui ne répond plus (redémarrage, réseau) ferait attendre chaque requête
// indéfiniment : au-delà de 10 secondes, la requête échoue et le client reçoit « service indisponible » (app.ts).
// Une connexion coupée est simplement remplacée à la requête suivante : l'erreur est journalisée, sans arrêter l'API.
export const prisma = new PrismaClient({
  adapter: new PrismaPg(
    { connectionString: config.databaseUrl, connectionTimeoutMillis: 10_000, idleTimeoutMillis: 30_000 },
    {
      onPoolError: (error) => console.error('Base de données : connexion inactive interrompue', error.message),
      onConnectionError: (error) => console.error('Base de données : connexion interrompue pendant une transaction', error.message),
    },
  ),
  // En production, les erreurs ne recopient pas la requête (et donc les données envoyées, comme une empreinte de mot de
  // passe) dans leur message, qui finit dans les journaux.
  errorFormat: config.production ? 'minimal' : 'colorless',
});
