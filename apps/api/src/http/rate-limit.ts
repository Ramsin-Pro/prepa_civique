import { type Options, rateLimit } from 'express-rate-limit';

// Limites de requêtes de l'API : réglages communs. Un refus a la forme habituelle des erreurs de l'API (JSON en français),
// le statut 429 et l'en-tête Retry-After (secondes avant de réessayer), au lieu du texte anglais par défaut.

export const tooManyRequests = { error: { code: 'too_many_requests', message: 'Trop de demandes. Réessayez dans quelques minutes.' } };

/** Limiteur avec les en-têtes standard (RateLimit, Retry-After au refus) et la réponse JSON de l'API. */
export const limiter = (options: Partial<Options>) =>
  rateLimit({ standardHeaders: 'draft-8', legacyHeaders: false, message: tooManyRequests, ...options });
