import { RequestError } from './client';

// Nouveaux essais automatiques après un échec passager (réseau coupé, réseau trop lent, panne de quelques secondes).
// Hors ligne, on attend le retour de la connexion sans compter d'essai ; en ligne, on espace les essais.

/** Attentes entre deux essais : 1 s, 2 s, 4 s, 8 s (plus un peu de hasard pour ne pas repartir tous ensemble). */
const BACKOFF_MS = [1_000, 2_000, 4_000, 8_000];
/** Attente maximale demandée par le serveur (429) acceptée pour un essai automatique. */
const MAX_RETRY_AFTER_MS = 30_000;
/** Même sans événement `online`, on retente de temps en temps : certains téléphones ne le signalent pas. */
const OFFLINE_POLL_MS = 20_000;

const aborted = () => new RequestError(0, null, 'Demande annulée.', {}, 'aborted');

/** Attend `ms` millisecondes, ou moins si la connexion revient. Rejette si `signal` est annulé. */
export function pause(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const done = () => {
      clearTimeout(timer);
      window.removeEventListener('online', done);
      signal?.removeEventListener('abort', cancel);
      resolve();
    };
    const cancel = () => {
      clearTimeout(timer);
      window.removeEventListener('online', done);
      reject(aborted());
    };
    const timer = setTimeout(done, ms);
    window.addEventListener('online', done);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

/** Attend le retour de la connexion (événement `online`), au plus `OFFLINE_POLL_MS`. */
export function waitForOnline(signal?: AbortSignal): Promise<void> {
  if (typeof navigator === 'undefined' || navigator.onLine) return Promise.resolve();
  return pause(OFFLINE_POLL_MS, signal);
}

export type RetryInfo = {
  /** L'appareil est hors ligne : l'envoi repartira au retour de la connexion. */
  offline: boolean;
  /** Numéro de l'essai qui va suivre (2 pour le premier nouvel essai). */
  attempt: number;
  error: RequestError;
};

export type RetryOptions = {
  signal?: AbortSignal;
  /** Essais en ligne au total, premier compris. Hors ligne, l'attente ne compte pas. */
  attempts?: number;
  /** Appelé avant chaque attente : la page peut dire « nouvel essai… » ou « en attente de la connexion ». */
  onRetry?: (info: RetryInfo) => void;
};

/**
 * Lance `task` et la relance après un échec passager (`RequestError.retryable`). Une erreur définitive (400, 403, 404,
 * 409…) ou une annulation est levée tout de suite ; après le dernier essai, la dernière erreur est levée.
 */
export async function withRetry<T>(task: (signal?: AbortSignal) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { signal, attempts = BACKOFF_MS.length + 1, onRetry } = options;
  let attempt = 1;
  for (;;) {
    try {
      return await task(signal);
    } catch (error) {
      if (!(error instanceof RequestError) || !error.retryable || signal?.aborted) throw error;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offline) {
        onRetry?.({ offline: true, attempt, error });
        await waitForOnline(signal);
        continue;
      }
      if (attempt >= attempts) throw error;
      const wait = error.retryAfterMs ?? BACKOFF_MS[Math.min(attempt - 1, BACKOFF_MS.length - 1)]!;
      if (wait > MAX_RETRY_AFTER_MS) throw error;
      attempt += 1;
      onRetry?.({ offline: false, attempt, error });
      await pause(wait + Math.random() * 300, signal);
    }
  }
}
