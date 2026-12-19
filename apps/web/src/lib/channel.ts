// Canal d'acquisition de la visite (A08) : utm_source, sinon le site d'origine. Gardé pour la session
// de navigation seulement, puis transmis à l'inscription. Aucun traceur, aucun cookie.

const KEY = 'repere:canal';

const KNOWN_SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)(facebook|fb)\.com$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)tiktok\.com$/, 'tiktok'],
  [/(^|\.)youtube\.com$/, 'youtube'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'x'],
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)whatsapp\.com$/, 'whatsapp'],
];

/** Canal tel qu'il est compté : minuscules, lettres, chiffres, point, tiret et soulignement, 50 caractères au plus. */
const cleanChannel = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);

/** Canal de la visite en cours, calculé à la première page vue. */
export function detectChannel(): string {
  // utm_source vient de l'adresse : n'importe qui peut y écrire n'importe quoi, d'où le nettoyage.
  const utm = cleanChannel(new URLSearchParams(window.location.search).get('utm_source') ?? '');
  if (utm) return utm;
  if (!document.referrer) return 'direct';
  try {
    const host = new URL(document.referrer).hostname;
    if (host === window.location.hostname) return 'direct';
    return KNOWN_SOURCES.find(([pattern]) => pattern.test(host))?.[1] ?? host.replace(/^www\./, '').slice(0, 50);
  } catch {
    return 'direct';
  }
}

export function readChannel(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Mémorise le canal pour la session ; renvoie true si c'est la première page vue de la session. */
export function rememberChannel(channel: string): boolean {
  try {
    if (sessionStorage.getItem(KEY)) return false;
    sessionStorage.setItem(KEY, channel);
    return true;
  } catch {
    return false;
  }
}
