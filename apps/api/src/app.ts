import cookieParser from 'cookie-parser';
import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express';
import helmet from 'helmet';
import { pinoHttp, type StdSerializedResults } from 'pino-http';
import Stripe from 'stripe';
import { ZodError, z } from 'zod';
import { loadSession } from './auth/sessions.js';
import { config } from './config.js';
import { Prisma } from './generated/prisma/client.js';
import { clientIpFromTrustedProxy } from './http/client-ip.js';
import { HttpError, notFound } from './http/errors.js';
import { sameOrigin } from './http/origin.js';
import { limiter } from './http/rate-limit.js';
import { accountRouter } from './routes/account.js';
import { adminRouter } from './routes/admin/index.js';
import { authRouter } from './routes/auth.js';
import { checkoutRouter, stripeWebhookRouter } from './routes/checkout.js';
import { contentRouter } from './routes/content.js';
import { examsRouter } from './routes/exams.js';
import { favoritesRouter } from './routes/favorites.js';
import { glossaryRouter } from './routes/glossary.js';
import { healthRouter } from './routes/health.js';
import { organizationsRouter } from './routes/organizations.js';
import { pathsRouter } from './routes/paths.js';
import { progressRouter } from './routes/progress.js';
import { reportsRouter } from './routes/reports.js';
import { speechRouter } from './routes/speech.js';
import { trainingRouter } from './routes/training.js';

// Messages par défaut du validateur en français : une règle sans message dédié n'affiche jamais d'anglais à l'écran.
z.config(z.locales.fr());

// Codes Prisma d'une base injoignable ou saturée : connexion impossible, perdue, délai dépassé, plus de connexion libre.
const DATABASE_UNAVAILABLE_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024', 'P2037']);
const serviceUnavailable = () => new HttpError(503, 'service_unavailable', 'Le service est momentanément indisponible. Réessayez dans un instant.');

/**
 * Erreurs techniques connues, traduites en réponse claire au lieu d'un 500 générique : base ou prestataire de paiement
 * indisponible (503, réessayer plus tard), conflit d'écriture simultanée (409), ligne disparue entre deux requêtes (404).
 * Null pour une erreur inattendue.
 */
function knownFailure(error: unknown): HttpError | null {
  if (error instanceof Prisma.PrismaClientInitializationError) return serviceUnavailable();
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (DATABASE_UNAVAILABLE_CODES.has(error.code)) return serviceUnavailable();
    if (error.code === 'P2002') return new HttpError(409, 'conflict', 'Cette action vient déjà d’être faite. Actualisez la page.');
    if (error.code === 'P2034') return new HttpError(409, 'retry', 'Beaucoup de demandes arrivent en même temps. Réessayez dans un instant.');
    if (error.code === 'P2025') return new HttpError(404, 'not_found', 'Ressource introuvable.');
  }
  if (error instanceof Stripe.errors.StripeError) {
    return new HttpError(503, 'payment_unavailable', 'Le service de paiement ne répond pas pour le moment. Réessayez dans quelques minutes.');
  }
  return null;
}

/** Gestionnaire d’erreurs de l’API. Exporté pour les tests. */
export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const known = error instanceof HttpError ? null : knownFailure(error);
  if (known) {
    // Journalisée quand même : une panne de la base ou de Stripe doit se voir, même si le client reçoit un message clair.
    req.log.error({ err: error }, `Erreur traduite en ${known.status} (${known.code})`);
    res.status(known.status).json({ error: { code: known.code, message: known.message } });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'invalid_request',
        message: 'La requête est invalide.',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    });
    return;
  }
  // Erreurs du lecteur JSON d'Express (corps illisible, trop gros…)
  const status: unknown = error?.status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    res.status(status).json({ error: { code: 'invalid_request', message: 'La requête est invalide.' } });
    return;
  }

  req.log.error({ err: error }, 'Erreur non gérée');
  res.status(500).json({ error: { code: 'internal_error', message: 'Une erreur est survenue. Réessayez dans un instant.' } });
};

/**
 * Requête telle qu'elle apparaît dans les journaux : sans ses paramètres (recherche par email `?q=`, jetons…),
 * ni le code d'invitation d'une structure, qui suffit à occuper ses places. Exportée pour les tests.
 */
export const serializeRequest = ({ query: _query, ...req }: StdSerializedResults['req']) => ({
  ...req,
  url: req.url.replace(/\?.*/s, '').replace(/(\/organizations\/join\/)[^/]+/i, '$1***'),
});

/**
 * Réponses de l'API jamais gardées en cache par défaut (données propres à la personne, droits Premium, progression) :
 * une route qui veut être mise en cache le dit elle-même (extraits audio de /api/speech), et remplace cette valeur.
 * Exportée pour les tests.
 */
export const noStoreByDefault: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
};

const JSON_LIMIT = '100kb';
const ADMIN_JSON_LIMIT = '1mb';

export function createApp() {
  const app = express();

  app.set('trust proxy', config.trustProxy);
  app.use('/api', noStoreByDefault);
  app.use(clientIpFromTrustedProxy);
  app.use(helmet());
  app.use(
    pinoHttp({
      enabled: config.env !== 'test',
      autoLogging: { ignore: (req) => req.url === '/api/health' },
      serializers: { req: serializeRequest },
      // Jamais de jeton de session, de cookie ou de signature dans les journaux. Le Referer d'une page ouverte depuis
      // un email (/reinitialiser-mot-de-passe?jeton=…, /confirmer-email?jeton=…) porte le jeton du lien.
      redact: [
        'req.headers.cookie',
        'req.headers.authorization',
        'req.headers["stripe-signature"]',
        'req.headers.referer',
        'req.headers["x-repere-proxy"]',
        'res.headers["set-cookie"]',
      ],
    }),
  );
  // Notifications de Stripe : corps brut conservé pour vérifier la signature, hors limite de débit et hors session.
  app.use(
    '/api/payments/stripe/webhook',
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as Request).rawBody = buf;
      },
    }),
    stripeWebhookRouter,
  );

  // Corps JSON : 100 ko, sauf dans le back-office, où une page de contenu (jusqu'à 100 000 caractères, environ 200 ko en
  // UTF-8) et l'import de questions vont au-delà. Les routes du back-office restent réservées à l'équipe (staff()).
  app.use('/api/admin', express.json({ limit: ADMIN_JSON_LIMIT }));
  app.use(express.json({ limit: JSON_LIMIT }));
  app.use(cookieParser());
  // Limite globale contre les abus. Elle reste large : toute une salle d'association passe souvent par une seule
  // connexion (une seule adresse IP), et chaque page appelle l'API plusieurs fois. Les routes sensibles (connexion,
  // double authentification, formulaires, voix) ont leurs propres limites, bien plus strictes.
  app.use('/api', limiter({ windowMs: 15 * 60 * 1000, limit: 3000 }));
  app.use('/api', loadSession, sameOrigin);

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/account', accountRouter);
  app.use('/api/paths', pathsRouter);
  app.use('/api/training', trainingRouter);
  app.use('/api/exams', examsRouter);
  app.use('/api/progress', progressRouter);
  app.use('/api/glossary', glossaryRouter);
  app.use('/api/favorites', favoritesRouter);
  app.use('/api/speech', speechRouter);
  app.use('/api/organizations', organizationsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api', reportsRouter);
  app.use('/api', checkoutRouter);
  app.use('/api', contentRouter);
  app.use('/api', () => {
    throw notFound('Cette adresse ne correspond à aucun service.');
  });

  app.use(errorHandler);
  return app;
}
