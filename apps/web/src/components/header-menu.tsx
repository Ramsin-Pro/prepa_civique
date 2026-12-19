'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { Me } from '@/lib/types';
import { NavIcon, type NavIconName } from './nav-icons';

type NavItem = { href: string; label: string };

let account: Promise<Me | null> | null = null;

/** Compte connecté, demandé une seule fois par page (l'en-tête reste statique côté serveur). */
export function useAccount(): Me | null | undefined {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  useEffect(() => {
    account ??= fetch('/api/auth/me')
      .then((res) => (res.ok ? (res.json() as Promise<{ user: Me | null }>) : { user: null }))
      .then((body) => body.user)
      .catch(() => {
        // Coupure réseau : affiché comme non connecté pour cette fois, mais redemandé à la prochaine page plutôt que
        // gardé en mémoire jusqu'au prochain rechargement complet.
        account = null;
        return null;
      });
    let cancelled = false;
    void account.then((user) => !cancelled && setMe(user));
    return () => {
      cancelled = true;
    };
  }, []);
  return me;
}

const isCurrent = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

/** Rubrique du menu principal : celle où l'on se trouve est signalée, à l'œil et aux lecteurs d'écran (aria-current). */
export function NavLink({ href, label }: NavItem) {
  const pathname = usePathname();
  return (
    <Link
      href={href}
      aria-current={isCurrent(pathname, href) ? 'page' : undefined}
      className="hidden decoration-ocre-500 decoration-[3px] underline-offset-[10px] hover:text-sapin-700 hover:underline aria-[current=page]:text-sapin-700 aria-[current=page]:underline lg:inline"
    >
      {label}
    </Link>
  );
}

/** Pastille « Premium » : l'accès payant se voit partout où la personne est connectée. */
export function PremiumBadge({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full bg-ocre-100 px-2.5 py-0.5 text-petit font-bold leading-6 text-ocre-700 ${className}`}>
      <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5l1.9 3.9 4.3.6-3.1 3 .7 4.3L8 11.3l-3.8 2 .7-4.3-3.1-3 4.3-.6z" />
      </svg>
      Premium
    </span>
  );
}

/** Initiale de l'adresse email, en pastille : repère visuel du compte connecté. */
function Avatar({ email }: { email: string }) {
  return (
    <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-sapin-700 font-titre text-[0.95rem] font-semibold uppercase text-white">
      {email.charAt(0)}
    </span>
  );
}

/** Lien de compte de l'en-tête : « Se connecter », ou le tableau de bord avec l'accès Premium. Réserve sa place pendant le chargement. */
export function AccountLink() {
  const me = useAccount();
  if (me === undefined) return <span className="hidden w-40 lg:inline-block" aria-hidden="true" />;
  if (!me) {
    return (
      <Link href="/connexion" className="hidden font-bold hover:text-sapin-700 hover:underline lg:inline">
        Se connecter
      </Link>
    );
  }
  return (
    <Link
      href="/espace"
      aria-label={me.premium.active ? 'Mon suivi, accès Premium' : 'Mon suivi'}
      className="hidden min-h-11 items-center gap-2 rounded-full border border-ligne bg-white py-1 pl-1 pr-3 font-bold transition-colors hover:border-sapin-500 hover:text-sapin-700 lg:inline-flex"
    >
      <Avatar email={me.email} />
      <span className="hidden xl:inline">Mon suivi</span>
      {me.premium.active && <PremiumBadge />}
    </Link>
  );
}

/** Rubriques du menu des petits écrans, rangées par besoin, chacune avec une phrase qui dit à quoi elle sert. */
const menuGroups: { title: string; links: { href: string; label: string; hint: string; icon: NavIconName }[] }[] = [
  {
    title: 'Se préparer',
    links: [
      { href: '/entrainement', label: 'S’entraîner', hint: 'Des questions par thème, corrigées', icon: 'train' },
      { href: '/examen-blanc', label: 'Examen blanc', hint: '40 questions, comme le jour de l’examen', icon: 'exam' },
      { href: '/fiches', label: 'Fiches de révision', hint: 'L’essentiel, à lire ou à écouter', icon: 'sheets' },
      { href: '/lexique', label: 'Lexique', hint: 'Les mots difficiles expliqués', icon: 'glossary' },
    ],
  },
  {
    title: 'Offres',
    links: [
      { href: '/tarifs', label: 'Tarifs', hint: 'Gratuit ou Premium', icon: 'price' },
      { href: '/associations', label: 'Associations', hint: 'Préparer tout un groupe', icon: 'group' },
    ],
  },
  {
    title: 'Aide',
    links: [
      { href: '/faq', label: 'Aide et questions', hint: 'Quel examen pour moi, compte, paiement', icon: 'help' },
      { href: '/contact', label: 'Nous écrire', hint: 'Une question, un problème', icon: 'mail' },
    ],
  },
];

/** Menu des petits écrans : le compte en tête, puis toutes les rubriques avec leur icône et leur rôle. */
export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const me = useAccount();
  const pathname = usePathname();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  // Une navigation referme le menu.
  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    // Toucher l'écran hors du menu le referme aussi.
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="menu-mobile"
        className="inline-flex min-h-11 items-center gap-2 rounded-bouton border-2 border-ligne px-3 font-bold"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        {open ? 'Fermer' : 'Menu'}
      </button>
      {open && (
        <nav
          ref={panelRef}
          id="menu-mobile"
          aria-label="Menu"
          className="absolute inset-x-0 top-18 z-40 max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-b border-ligne bg-white shadow-carte"
        >
          <div className="mx-auto max-w-6xl px-4 py-4">
            {me ? (
              <Link href="/espace" className="flex items-center gap-3 rounded-carte border border-ligne bg-papier p-3 hover:border-sapin-500">
                <Avatar email={me.email} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-bold">
                    Mon suivi {me.premium.active && <PremiumBadge />}
                  </span>
                  <span className="block truncate text-petit text-encre-doux">{me.email}</span>
                </span>
              </Link>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link href="/connexion" className="inline-flex min-h-12 items-center justify-center rounded-bouton border-2 border-encre font-bold">
                  Se connecter
                </Link>
                <Link href="/inscription" className="inline-flex min-h-12 items-center justify-center rounded-bouton bg-sapin-700 font-bold text-white">
                  Créer un compte
                </Link>
              </div>
            )}
            {me?.staff && (
              <Link href="/admin" className="mt-2 flex min-h-12 items-center gap-3 rounded-bouton px-3 font-bold hover:bg-papier">
                <NavIcon name="admin" className="size-5 text-sapin-700" />
                Back-office
              </Link>
            )}
            {menuGroups.map((group) => (
              <div key={group.title} className="mt-5">
                <p className="px-3 text-petit font-bold uppercase tracking-[0.08em] text-encre-doux">{group.title}</p>
                <ul className="mt-1 grid gap-0.5">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        aria-current={isCurrent(pathname, link.href) ? 'page' : undefined}
                        className="flex min-h-14 items-center gap-3 rounded-bouton px-3 py-2 hover:bg-papier aria-[current=page]:bg-sapin-50"
                      >
                        <span className="grid size-10 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700">
                          <NavIcon name={link.icon} className="size-5" />
                        </span>
                        <span>
                          <span className="block font-bold">{link.label}</span>
                          <span className="block text-petit text-encre-doux">{link.hint}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}

// Pendant une série de questions ou un examen, les boutons de réponse ont le bas de l'écran : pas de barre.
const HIDDEN_BOTTOM_NAV = [/^\/admin/, /^\/entrainement\/[^/]+\/.+/, /^\/examen-blanc\/[^/]+/, /^\/paiement/, /^\/espace\/structure\/affiche/];

/** Barre du bas sur téléphone : les 5 destinations principales toujours à portée de pouce, avec un libellé écrit. */
export function BottomNav() {
  const pathname = usePathname();
  const me = useAccount();
  if (HIDDEN_BOTTOM_NAV.some((pattern) => pattern.test(pathname))) return null;
  const items: { href: string; label: string; icon: NavIconName; match?: string[] }[] = [
    { href: '/', label: 'Accueil', icon: 'home' },
    { href: '/entrainement', label: 'Réviser', icon: 'train', match: ['/entrainement', '/parcours'] },
    { href: '/examen-blanc', label: 'Examen', icon: 'exam' },
    { href: '/fiches', label: 'Fiches', icon: 'sheets', match: ['/fiches', '/lexique'] },
    // Pendant le chargement du compte, « Mon compte » (qui renvoie vers la connexion si besoin) : pas de clignotement.
    me === null
      ? { href: '/connexion', label: 'Connexion', icon: 'login', match: ['/connexion', '/inscription', '/mot-de-passe-oublie'] }
      : { href: '/espace', label: 'Suivi', icon: 'account', match: ['/espace', '/progression'] },
  ];
  return (
    <nav
      id="barre-navigation"
      aria-label="Navigation rapide"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-ligne bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden print:hidden"
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {items.map((item) => {
          const current = (item.match ?? [item.href]).some((href) => isCurrent(pathname, href));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className="relative flex min-h-16 flex-col items-center justify-center gap-1 px-0.5 text-petit font-bold leading-tight text-encre-doux aria-[current=page]:text-sapin-700"
              >
                {current && <span aria-hidden="true" className="absolute inset-x-4 top-0 h-[3px] rounded-b-full bg-ocre-500" />}
                <NavIcon name={item.icon} className="size-6" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
