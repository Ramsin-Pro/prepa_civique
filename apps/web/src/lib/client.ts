import { CONNECTION_LOST, NOT_FOUND, OFFLINE, SERVICE_UNAVAILABLE, SESSION_EXPIRED, TIMEOUT, TOO_MANY_REQUESTS } from './errors';

// Appels à l'API depuis le navigateur (composants client). Chaque appel a un délai maximum, n'est jamais servi par le
// cache du navigateur, et toute erreur devient un `RequestError` au message lisible : réseau coupé, réseau trop lent,
// session expirée, trop de demandes, panne du serveur, page HTML renvoyée par un proxy à la place du JSON.

/** Délai maximum par défaut d'une demande : au-delà, sur un réseau mobile, mieux vaut dire que c'est trop lent. */
export const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Nature de l'échec : `offline` (pas de réseau), `network` (coupure en route), `timeout` (trop lent), `invalid`
 * (réponse illisible, par exemple une page HTML d'un proxy), `http` (le serveur a répondu par une erreur),
 * `aborted` (la page a annulé la demande, rien à afficher).
 */
export type RequestErrorKind = 'offline' | 'network' | 'timeout' | 'invalid' | 'http' | 'aborted';

export class RequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    /** Messages d'erreur par champ du formulaire (validation de l'API). */
    readonly fields: Record<string, string> = {},
    readonly kind: RequestErrorKind = 'http',
    /** Attente demandée par le serveur avant un nouvel essai (en-tête Retry-After), en millisecondes. */
    readonly retryAfterMs: number | null = null,
  ) {
    super(message);
    this.name = 'RequestError';
  }

  /** Échec passager : le même envoi a des chances d'aboutir un peu plus tard. */
  get retryable(): boolean {
    if (this.kind === 'aborted') return false;
    if (this.kind !== 'http') return true;
    return this.status === 408 || this.status === 429 || this.status >= 500;
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type RequestOptions = {
  body?: unknown;
  /** Délai maximum en millisecondes (corps de la réponse compris). */
  timeoutMs?: number;
  /** Annulation par la page (composant démonté, nouvelle série) : l'erreur est alors de nature `aborted`. */
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** En-têtes de la réponse (par exemple `Date`, pour caler le chronomètre sur l'heure du serveur). */
  onHeaders?: (headers: Headers) => void;
};

type ErrorBody = {
  error?: {
    code?: unknown;
    message?: unknown;
    details?: { path?: unknown; message?: unknown }[];
  };
};

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Message par défaut d'une erreur HTTP sans message lisible de l'API. */
function statusMessage(status: number): string {
  if (status === 401) return SESSION_EXPIRED;
  if (status === 404) return NOT_FOUND;
  if (status === 429) return TOO_MANY_REQUESTS;
  return SERVICE_UNAVAILABLE;
}

function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/** Lecture du corps : JSON attendu ; `undefined` si vide, `invalid` si illisible (HTML d'un proxy, JSON tronqué). */
function parseBody(text: string, contentType: string | null): { data: unknown; invalid: boolean } {
  if (text.trim() === '') return { data: undefined, invalid: false };
  if (contentType && !/json/i.test(contentType)) return { data: undefined, invalid: true };
  try {
    return { data: JSON.parse(text) as unknown, invalid: false };
  } catch {
    return { data: undefined, invalid: true };
  }
}

/**
 * Demande à l'API. Renvoie le corps JSON (ou `undefined` pour une réponse vide), sinon lève un `RequestError`.
 * Le délai maximum couvre aussi la lecture du corps : une réponse qui arrive au compte-gouttes finit en `timeout`.
 */
export async function request<T = unknown>(method: Method, url: string, options: RequestOptions = {}): Promise<T> {
  const { body, timeoutMs = DEFAULT_TIMEOUT_MS, signal, headers = {}, onHeaders } = options;
  if (signal?.aborted) throw new RequestError(0, null, 'Demande annulée.', {}, 'aborted');

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const forwardAbort = () => controller.abort();
  signal?.addEventListener('abort', forwardAbort, { once: true });

  const failure = (): RequestError => {
    if (signal?.aborted) return new RequestError(0, null, 'Demande annulée.', {}, 'aborted');
    if (timedOut) return new RequestError(0, null, TIMEOUT, {}, 'timeout');
    if (isOffline()) return new RequestError(0, null, OFFLINE, {}, 'offline');
    return new RequestError(0, null, CONNECTION_LOST, {}, 'network');
  };

  let res: Response;
  let text: string;
  try {
    res = await fetch(url, {
      method,
      // Jamais de réponse de l'API tirée du cache : la progression et les droits changent à chaque réponse.
      cache: 'no-store',
      credentials: 'same-origin',
      headers: body === undefined ? headers : { 'Content-Type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    text = res.status === 204 ? '' : await res.text();
  } catch {
    throw failure();
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', forwardAbort);
  }

  onHeaders?.(res.headers);
  const { data, invalid } = parseBody(text, res.headers.get('content-type'));
  if (!res.ok) {
    const error = (data as ErrorBody | undefined)?.error;
    const fields = Object.fromEntries(
      (Array.isArray(error?.details) ? error.details : []).flatMap((detail) =>
        typeof detail?.path === 'string' && typeof detail.message === 'string' ? [[detail.path, detail.message]] : [],
      ),
    );
    // Pour une erreur de saisie, le message du premier champ est plus utile que « La requête est invalide ».
    const message = Object.values(fields)[0] ?? (typeof error?.message === 'string' ? error.message : statusMessage(res.status));
    throw new RequestError(
      res.status,
      typeof error?.code === 'string' ? error.code : null,
      message,
      fields,
      'http',
      parseRetryAfter(res.headers.get('retry-after')),
    );
  }
  // Réponse « réussie » mais illisible : souvent la page d'un proxy ou d'un portail Wi-Fi. On la traite comme une panne passagère.
  if (invalid) throw new RequestError(res.status, 'invalid_response', SERVICE_UNAVAILABLE, {}, 'invalid');
  return data as T;
}

/** Envoi d'un formulaire ou d'une action (forme historique, gardée pour les formulaires du site). */
export function send<T = unknown>(method: Method, url: string, body?: unknown, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
  return request<T>(method, url, { ...options, body });
}

/** Lecture JSON d'une ressource de l'API. */
export function getJson<T = unknown>(url: string, options: Omit<RequestOptions, 'body'> = {}): Promise<T> {
  return request<T>('GET', url, options);
}

export const errorMessage = (error: unknown) => (error instanceof Error && error.message ? error.message : SERVICE_UNAVAILABLE);

/** Annulation volontaire (composant démonté, demande remplacée) : rien à afficher. */
export const isAborted = (error: unknown) => error instanceof RequestError && error.kind === 'aborted';
