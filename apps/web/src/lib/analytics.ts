import { useEffect, useRef } from 'react';

/** Ce qui amène l'invitation à créer un compte, tel que compté dans les statistiques internes. */
export type AccountWallPlace = 'trial' | 'exam' | 'listen';

/** Événements de l'entonnoir du compte envoyés par le navigateur (audit conversion du 21/11/2026, P1-5). */
export type AccountEvent =
  | { event: 'account_wall_view' | 'account_wall_click'; place: AccountWallPlace; path?: string }
  | { event: 'signup_start'; path?: string };

/**
 * Compteur interne (A08), sans cookie ni identifiant durable : le serveur ne garde qu'une empreinte qui change chaque
 * jour. `keepalive` : l'envoi survit au changement de page qui suit un clic. Un échec ne gêne jamais la personne.
 */
export function trackAccountEvent(payload: AccountEvent) {
  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Navigateur sans fetch ou hors ligne : rien à faire.
  }
}

/** Tranche du retour d'un appareil, comptée par rapport à sa première visite : premier jour, jours 2 à 7, jours 8 à 30. */
export type ReturnDayPlace = 'j1' | 'j2-7' | 'j8-30';

/**
 * Visites de cet appareil, gardées dans le navigateur seulement (stockage local). Hors de l'espace « repere: » que la
 * déconnexion efface : ces données sont celles de l'appareil, pas d'un compte, et ne contiennent rien de personnel.
 * - `premiere` : jour de la première visite (AAAA-MM-JJ, heure locale) ;
 * - `visites` : nombre de visites (une par session de navigation, comme la mesure des visites) ;
 * - `tranches` : tranches du retour déjà envoyées.
 */
export type DeviceVisits = { premiere: string; visites: number; tranches: ReturnDayPlace[] };

const DEVICE_KEY = 'repere-appareil:visites';
// Visite déjà comptée dans cette session de navigation (onglet), pour ne pas la compter à chaque page.
const SESSION_KEY = 'repere:visite-comptee';
const DAY_MS = 24 * 60 * 60 * 1000;
// Durée de vie des visites gardées : 13 mois au plus (comme la mesure d'audience exemptée de consentement, lignes
// directrices de la CNIL), puis l'appareil repart de zéro, comme à sa première visite.
const DEVICE_MAX_DAYS = 395;

/** Nombre de jours entre deux jours AAAA-MM-JJ (NaN si l'un est invalide). */
const daysBetween = (first: string, today: string) =>
  Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS);

/** Jour local de la date donnée, au format AAAA-MM-JJ. */
export function localDay(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function readDeviceVisits(): DeviceVisits | null {
  const raw = localStorage.getItem(DEVICE_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<DeviceVisits>;
    if (typeof value.premiere !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.premiere)) return null;
    return {
      premiere: value.premiere,
      visites: typeof value.visites === 'number' && value.visites > 0 ? Math.floor(value.visites) : 1,
      tranches: Array.isArray(value.tranches) ? value.tranches.filter((place): place is ReturnDayPlace => ['j1', 'j2-7', 'j8-30'].includes(place)) : [],
    };
  } catch {
    return null;
  }
}

/**
 * Compte la visite en cours (une fois par session de navigation) et renvoie les visites de l'appareil. Peut être appelée
 * par plusieurs composants et plusieurs fois (mode strict de React) : la visite n'est comptée qu'une fois.
 * Renvoie null si le stockage du navigateur est indisponible (navigation privée stricte) : rien n'est alors mesuré.
 */
export function deviceVisit(today = localDay()): DeviceVisits | null {
  try {
    const stored = readDeviceVisits();
    const age = stored ? daysBetween(stored.premiere, today) : NaN;
    const known = stored && age >= 0 && age <= DEVICE_MAX_DAYS ? stored : null;
    if (known && sessionStorage.getItem(SESSION_KEY)) return known;
    const visits: DeviceVisits = known ? { ...known, visites: known.visites + 1 } : { premiere: today, visites: 1, tranches: [] };
    localStorage.setItem(DEVICE_KEY, JSON.stringify(visits));
    sessionStorage.setItem(SESSION_KEY, '1');
    return visits;
  } catch {
    return null;
  }
}

/** Tranche du jour par rapport à la première visite, ou null au-delà du 30e jour. */
export function returnDayPlace(first: string, today: string): ReturnDayPlace | null {
  const days = daysBetween(first, today);
  if (!Number.isFinite(days) || days < 0) return null;
  if (days === 0) return 'j1';
  if (days <= 6) return 'j2-7';
  if (days <= 29) return 'j8-30';
  return null;
}

/**
 * Retour des visiteurs (brainstorm du 21/11/2026, section 9) : au plus une fois par jour, et une seule fois par tranche,
 * l'appareil envoie la tranche du jour. Ainsi chaque appareil compte une fois au jour 1, une fois s'il revient dans la
 * semaine, une fois s'il revient dans le mois. Seule la tranche quitte l'appareil : ni date, ni cookie, ni parcours.
 * La tranche est notée avant l'envoi : l'effet rejoué par React en développement ne l'envoie pas deux fois.
 */
export function trackReturnDay(today = localDay()) {
  try {
    const visits = deviceVisit(today);
    if (!visits) return;
    const place = returnDayPlace(visits.premiere, today);
    if (!place || visits.tranches.includes(place)) return;
    localStorage.setItem(DEVICE_KEY, JSON.stringify({ ...visits, tranches: [...visits.tranches, place] }));
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event: 'return_day', place }),
      credentials: 'omit',
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Stockage indisponible ou navigateur sans fetch : rien n'est mesuré.
  }
}

/**
 * Compte un affichage une seule fois tant que le composant reste à l'écran : ni un nouveau rendu, ni l'effet rejoué par
 * React en développement (mode strict) n'envoient de second événement. Un nouvel événement ou un nouveau lieu, si.
 */
export function useTrackAccountView(payload: AccountEvent) {
  const sent = useRef<string | null>(null);
  const key = JSON.stringify(payload);
  useEffect(() => {
    if (sent.current === key) return;
    sent.current = key;
    trackAccountEvent(JSON.parse(key) as AccountEvent);
  }, [key]);
}
