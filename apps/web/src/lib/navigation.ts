/**
 * Adresse de retour après connexion : seulement un chemin du site, jamais un autre domaine. Les caractères de
 * contrôle et les barres obliques inverses sont refusés : le navigateur retire tabulations et retours à la ligne,
 * si bien que « /\t/site.example » deviendrait « //site.example », une autre adresse.
 */
export function safeNext(next: string | null | undefined, fallback = '/espace'): string {
  if (!next?.startsWith('/') || /[\u0000-\u001f\u007f\\]/.test(next)) return fallback;
  try {
    const url = new URL(next, 'https://repere.invalid');
    return url.origin === 'https://repere.invalid' ? url.pathname + url.search + url.hash : fallback;
  } catch {
    return fallback;
  }
}

/** Forme d'un code d'invitation d'une structure : il sert à construire l'adresse /rejoindre/<code>. */
export const INVITATION_CODE = /^[A-Za-z0-9-]{6,16}$/;

/**
 * Lien vers un autre site saisi dans le back-office (sources d'une fiche ou d'un parcours) : seulement http ou https,
 * sinon undefined. Un « javascript: » ou un « data: » ne devient jamais un lien cliquable.
 */
export function externalUrl(url: string | null | undefined): string | undefined {
  try {
    const parsed = new URL(String(url ?? '').trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

// Page où revenir après l'inscription : la confirmation de l'email s'ouvre depuis la messagerie, sans le paramètre
// `suite`. Elle est gardée sur l'appareil 2 jours (le lien de confirmation vaut 48 heures).
const PENDING_RETURN_KEY = 'repere:suite-inscription';
const PENDING_RETURN_MS = 2 * 24 * 60 * 60 * 1000;

/** Garde la page de retour pour après la confirmation de l'email ; null l'oublie. Navigateur seulement. */
export function rememberReturn(next: string | null) {
  try {
    if (next) window.localStorage.setItem(PENDING_RETURN_KEY, JSON.stringify({ next, savedAt: Date.now() }));
    else window.localStorage.removeItem(PENDING_RETURN_KEY);
  } catch {
    // Stockage indisponible (navigation privée) : la personne arrive simplement sur son espace.
  }
}

/** Page de retour gardée à l'inscription, encore valable, ou null. Navigateur seulement. */
export function pendingReturn(): string | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PENDING_RETURN_KEY) ?? 'null') as { next?: unknown; savedAt?: unknown } | null;
    if (!saved || typeof saved.next !== 'string' || typeof saved.savedAt !== 'number' || Date.now() - saved.savedAt > PENDING_RETURN_MS) return null;
    const next = safeNext(saved.next, '');
    return next || null;
  } catch {
    return null;
  }
}

// Message d'accueil après l'inscription (décision n° 31) : la page d'origine le lit une fois, puis le retire de l'adresse.
export const WELCOME_PARAM = 'bienvenue';

/** Page de retour après une inscription réussie, avec le paramètre du message d'accueil. */
export function withWelcome(next: string): string {
  const url = new URL(safeNext(next), 'https://repere.invalid');
  url.searchParams.set(WELCOME_PARAM, '1');
  return url.pathname + url.search + url.hash;
}
