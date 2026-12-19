'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAccount } from '@/components/header-menu';
import { deviceVisit } from '@/lib/analytics';

// Invitation à ajouter Repère à l'écran d'accueil du téléphone (audit conversion du 21/11/2026, P2-8 : « je préfère une
// application »). Discrète, sous l'en-tête, dans le flux de la page (pas de fenêtre par-dessus) :
// - seulement sur téléphone, à partir de la deuxième visite, et jamais si le site est déjà ouvert depuis l'écran d'accueil ;
// - une seule fois : proposée pendant une visite, elle ne revient pas aux visites suivantes ; « Fermer » la retire tout
//   de suite. Le refus est gardé dans le navigateur (stockage local), rien n'est envoyé ;
// - Android (Chrome, Edge, Samsung Internet) : bouton « Ajouter », qui ouvre la fenêtre d'installation du navigateur ;
//   iPhone : l'explication du menu Partager, seul moyen sur iOS ;
// - jamais pendant une série, un examen blanc, un paiement, une inscription ou une connexion, ni dans le back-office,
//   ni en même temps que le bandeau de confirmation de l'email.

/** Événement non standard de Chrome : la fenêtre d'installation, mise de côté pour l'ouvrir au clic sur « Ajouter ». */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

// Choix gardé dans l'appareil : « proposee » (déjà montrée), « fermee » (refusée), « ajoutee » (installée). Hors de l'espace
// « repere: » que la déconnexion efface : c'est un réglage de l'appareil, pas du compte.
const STORE_KEY = 'repere-appareil:installation';
// Montrée pendant cette session de navigation : elle reste affichée d'une page à l'autre de la même visite.
const SESSION_KEY = 'repere:installation-montree';

const HIDDEN_ON = [
  /^\/admin/,
  /^\/entrainement\/[^/]+\/.+/,
  /^\/examen-blanc\/[^/]+/,
  /^\/fiches\/[^/]+/, // mini-quiz de la fiche
  /^\/paiement/,
  /^\/inscription/,
  /^\/connexion/,
  /^\/confirmer-email/,
  /^\/mot-de-passe-oublie/,
  /^\/reinitialiser-mot-de-passe/,
  /^\/rejoindre/,
  /^\/espace\/structure\/affiche/,
];

// La fenêtre d'installation peut être annoncée avant que React n'ait fini de démarrer : un court script de la mise en page
// (app/layout.tsx) la met de côté dans `window.__repereInstallation` dès l'analyse de la page, et ce module prend le
// relais ensuite. Chrome n'affiche alors plus son propre bandeau : seule cette invitation propose l'ajout.
type WindowWithInstall = Window & { __repereInstallation?: InstallPromptEvent };
let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());
if (typeof window !== 'undefined') {
  deferredPrompt = (window as WindowWithInstall).__repereInstallation ?? null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    forgetPrompt();
    remember('ajoutee');
    notify();
  });
}
/** La fenêtre d'installation ne s'ouvre qu'une fois : on l'oublie dès qu'elle a servi. */
function forgetPrompt() {
  deferredPrompt = null;
  delete (window as WindowWithInstall).__repereInstallation;
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function remember(choice: 'proposee' | 'fermee' | 'ajoutee') {
  try {
    localStorage.setItem(STORE_KEY, choice);
    if (choice === 'proposee') sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Stockage indisponible (navigation privée stricte) : l'invitation n'est simplement pas retenue.
  }
}

/** iPhone ou iPod, hors des navigateurs intégrés aux applications (Facebook, Instagram…) qui n'ont pas le menu Partager. */
const isIphone = () => /iPhone|iPod/.test(navigator.userAgent) && !/FBAN|FBAV|FB_IAB|Instagram|Line\//.test(navigator.userAgent);

/** L'invitation peut-elle être proposée sur cet appareil, lors de cette visite ? */
function eligible(): boolean {
  try {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const phone = window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches;
    if (standalone || !phone) return false;
    const choice = localStorage.getItem(STORE_KEY);
    if (choice === 'fermee' || choice === 'ajoutee') return false;
    // Déjà proposée lors d'une visite précédente : pas une deuxième fois.
    if (choice === 'proposee' && !sessionStorage.getItem(SESSION_KEY)) return false;
    return (deviceVisit()?.visites ?? 0) >= 2;
  } catch {
    return false;
  }
}

export function InstallInvite() {
  const pathname = usePathname();
  const me = useAccount();
  const [platform, setPlatform] = useState<'iphone' | 'android' | null>(null);
  const [closed, setClosed] = useState(false);
  const prompt = useSyncExternalStore(subscribe, () => deferredPrompt, () => null);

  // Décidé une fois par chargement : appareil, visites et choix déjà fait.
  useEffect(() => {
    if (eligible()) setPlatform(isIphone() ? 'iphone' : 'android');
  }, []);

  const hiddenHere = HIDDEN_ON.some((pattern) => pattern.test(pathname));
  // Pas deux bandeaux l'un sur l'autre : tant que le bandeau « Confirmez votre adresse email » s'affiche, il passe avant.
  // On attend aussi de savoir si la personne est connectée, pour ne pas montrer l'invitation puis la retirer.
  const emailBanner = me === undefined || (me !== null && !me.emailVerified);
  // Sur Android, seulement quand le navigateur a proposé l'installation (site installable, pas déjà installé).
  const visible = !closed && !hiddenHere && !emailBanner && (platform === 'iphone' || (platform === 'android' && prompt !== null));

  // Notée comme proposée quand elle s'affiche vraiment (pas sur une page où elle reste cachée).
  useEffect(() => {
    if (visible) remember('proposee');
  }, [visible]);

  if (!visible) return null;

  function close() {
    remember('fermee');
    setClosed(true);
  }

  async function add() {
    const event = deferredPrompt;
    if (!event) return;
    forgetPrompt();
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      remember(outcome === 'accepted' ? 'ajoutee' : 'fermee');
    } catch {
      remember('fermee');
    }
    setClosed(true);
  }

  return (
    <aside aria-label="Ajouter Repère à l’écran d’accueil" className="border-b border-ligne bg-sapin-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-petit">
        <p className="py-1.5">
          Ajoutez Repère à votre écran d’accueil pour le retrouver en un geste.
          {platform === 'iphone' && (
            <>
              {' '}
              Touchez <strong className="whitespace-nowrap">Partager <ShareIcon /></strong>, puis{' '}
              <strong>Sur l’écran d’accueil</strong>.
            </>
          )}
        </p>
        <div className="flex items-center gap-4">
          {platform === 'android' && (
            <button type="button" onClick={add} className="min-h-11 rounded-md font-bold text-sapin-700 underline underline-offset-4">
              Ajouter
            </button>
          )}
          <button type="button" onClick={close} className="min-h-11 rounded-md text-encre-doux underline underline-offset-4">
            Fermer
          </button>
        </div>
      </div>
    </aside>
  );
}

/** Le bouton Partager de Safari (un carré et une flèche vers le haut), pour le reconnaître dans la barre. */
function ShareIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="inline-block h-[1.1em] w-[1.1em] -translate-y-px align-middle" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M8 7l4-4 4 4" />
      <path d="M6 11H5v10h14V11h-1" />
    </svg>
  );
}
