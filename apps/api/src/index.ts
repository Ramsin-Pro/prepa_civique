import { createApp } from './app.js';
import { config } from './config.js';
import { prisma } from './db.js';
import { runNotifications } from './maintenance/notifications.js';
import { runRetention } from './maintenance/retention.js';

const server = createApp().listen(config.port, () => {
  console.log(`API Prépa Civique prête sur http://localhost:${config.port}`);
});
// Derrière le proxy de l'hébergeur, qui garde ses connexions ouvertes un moment : l'API les garde plus longtemps que lui,
// sinon elle fermerait une connexion au moment où le proxy y envoie une requête (erreur 502 au hasard).
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

// Tâches quotidiennes, sans planificateur externe : durées de conservation (§9), fin d'accès Premium et rappels de révision.
// Un premier passage a lieu peu après le démarrage, sinon des redémarrages fréquents (mises à jour) les repousseraient
// sans fin. Les relancer est sans risque : chaque email est noté comme envoyé avant de partir, une seule fois.
// Un passage n'en lance jamais un second tant qu'il n'est pas fini.
let maintenanceRunning = false;
function runMaintenance() {
  if (maintenanceRunning) return;
  maintenanceRunning = true;
  Promise.all([runRetention(), runNotifications()])
    .then(([retention, notifications]) => console.log('Maintenance quotidienne', { retention, notifications }))
    .catch((error: unknown) => console.error('Échec de la maintenance', error))
    .finally(() => {
      maintenanceRunning = false;
    });
}

const maintenance =
  config.maintenanceHours > 0
    ? {
        first: setTimeout(runMaintenance, 5 * 60 * 1000),
        every: setInterval(runMaintenance, config.maintenanceHours * 60 * 60 * 1000),
      }
    : null;

// Arrêt propre (redéploiement : SIGTERM) : plus de nouvelle connexion, les requêtes en cours finissent (10 secondes au
// plus), puis la base est fermée. Fermer la base tout de suite couperait un paiement ou une inscription en plein milieu.
const SHUTDOWN_GRACE_MS = 10_000;
let stopping = false;

async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} reçu : arrêt de l'API`);
  if (maintenance) {
    clearTimeout(maintenance.first);
    clearInterval(maintenance.every);
  }
  const closed = new Promise<void>((resolve) => server.close(() => resolve()));
  server.closeIdleConnections();
  const timeout = new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), SHUTDOWN_GRACE_MS).unref());
  if ((await Promise.race([closed, timeout])) === 'timeout') {
    console.warn('Arrêt : des requêtes duraient encore, elles sont interrompues.');
    server.closeAllConnections();
  }
  await prisma.$disconnect().catch((error: unknown) => console.error('Arrêt : fermeture de la base', error));
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
