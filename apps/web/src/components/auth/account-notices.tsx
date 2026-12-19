'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { buttonClasses } from '@/components/button';
import { useAccount } from '@/components/header-menu';
import { errorMessage, send } from '@/lib/client';
import { plural } from '@/lib/labels';
import { WELCOME_PARAM } from '@/lib/navigation';
import type { PathSummary, Progress } from '@/lib/types';

// Messages du compte, sous l'en-tête (décision n° 31) :
// - une fois, après l'inscription : le compte est créé et l'essai gardé (paramètre « bienvenue », retiré de l'adresse) ;
// - tant que l'adresse n'est pas confirmée : un bandeau discret pour la confirmer, avec le renvoi de l'email.
// Pendant une série ou un examen blanc, la barre collée du quiz a le bas de l'écran et la question le haut : pas de
// bandeau. Ni sur les pages de compte, qui parlent déjà de l'email, ni dans le back-office.
const NO_EMAIL_BANNER = [
  /^\/admin/,
  /^\/entrainement\/[^/]+\/.+/,
  /^\/examen-blanc\/[^/]+/,
  /^\/inscription/,
  /^\/connexion/,
  /^\/confirmer-email/,
  /^\/espace\/structure\/affiche/,
];

/** « amina@gmail.com » devient « a••••@gmail.com » : l'écran d'un téléphone se lit par-dessus l'épaule. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return email;
  return `${email.slice(0, 1)}••••${email.slice(at)}`;
}

export function AccountNotices() {
  const pathname = usePathname();
  const me = useAccount();
  // Page où afficher le message d'accueil : il disparaît dès que l'on change de page.
  const [welcomeOn, setWelcomeOn] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(WELCOME_PARAM) !== '1') return;
    // Retiré de l'adresse : un rechargement ou un partage du lien ne le réaffiche pas.
    url.searchParams.delete(WELCOME_PARAM);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    setWelcomeOn(url.pathname);
  }, []);

  const welcome = welcomeOn !== null && welcomeOn === pathname && !pathname.startsWith('/admin');
  const confirm = !!me && !me.emailVerified && !NO_EMAIL_BANNER.some((pattern) => pattern.test(pathname));
  if (!welcome && !confirm) return null;

  return (
    <div className="border-b border-ligne">
      {welcome && <WelcomePanel pathname={pathname} pathSlug={me?.path?.slug ?? null} onClose={() => setWelcomeOn(null)} />}
      {confirm && <ConfirmEmailBanner email={me.email} />}
    </div>
  );
}

function ConfirmEmailBanner({ email }: { email: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function resend() {
    setState('sending');
    setError(null);
    try {
      await send('POST', '/api/auth/resend-verification', { email });
      setState('sent');
    } catch (caught) {
      // Limite atteinte (une minute entre deux emails, 5 par jour) : l'API dit quoi faire.
      setError(errorMessage(caught));
      setState('idle');
    }
  }

  return (
    <div className="bg-ocre-100/60">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-petit">
        <p className="py-1.5">
          <span className="font-bold">Confirmez votre adresse email</span> : nous vous avons écrit à {maskEmail(email)}.
        </p>
        {state === 'sent' ? (
          <p role="status" className="py-1.5 font-bold text-sapin-700">
            Email renvoyé. Regardez aussi dans les courriers indésirables.
          </p>
        ) : (
          <button
            type="button"
            onClick={resend}
            disabled={state === 'sending'}
            className="min-h-11 rounded-md font-bold text-sapin-700 underline underline-offset-4 disabled:opacity-60"
          >
            {state === 'sending' ? 'Envoi…' : 'Renvoyer l’email'}
          </button>
        )}
        {error && (
          <p role="alert" className="w-full pb-1.5 text-brique-700">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Juste après l'inscription (audit conversion, P1-1) : on dit que l'essai est gardé et on montre ce que le compte
 * gratuit ouvre, avec un seul bouton plein, l'examen blanc. Une seule fois : le panneau se ferme et ne revient pas.
 */
function WelcomePanel({ pathname, pathSlug, onClose }: { pathname: string; pathSlug: string | null; onClose: () => void }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Le parcours de la page (/entrainement/<parcours>/…), sinon celui du compte, sinon le premier ouvert.
      const fromPage = /^\/entrainement\/([^/?#]+)/.exec(pathname)?.[1] ?? null;
      let slug = fromPage ?? pathSlug;
      if (!slug) {
        const paths = await fetch('/api/paths').then((res) => (res.ok ? (res.json() as Promise<PathSummary[]>) : []));
        slug = paths.find((path) => path.active)?.slug ?? null;
      }
      if (!slug) return;
      const res = await fetch(`/api/progress?path=${encodeURIComponent(slug)}`);
      if (res.ok && !cancelled) setProgress((await res.json()) as Progress);
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname, pathSlug]);

  const onExamPage = pathname.startsWith('/examen-blanc');
  const slug = progress?.path.slug;
  const seen = progress?.totals.seen ?? 0;
  const toReview = progress?.totals.errors ?? 0;
  const topic = progress?.recommendation.kind === 'topic' ? progress.recommendation : null;

  return (
    <section role="status" aria-labelledby="bienvenue-compte" className="bg-sapin-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 id="bienvenue-compte" className="font-texte text-[1.1875rem] font-bold tracking-normal text-sapin-900">
            Votre compte est prêt.
          </h2>
          <p className="mt-1 text-petit text-encre">
            {seen > 0 ? `Vos ${plural(seen, 'réponse', 'réponses')} d’essai sont gardées. ` : 'Vos réponses d’essai sont gardées. '}
            {onExamPage ? 'Votre examen blanc gratuit vous attend juste en dessous.' : 'Voici ce que votre compte gratuit vous ouvre :'}
          </p>
          {!onExamPage && (
            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link href={slug ? `/examen-blanc?parcours=${slug}` : '/examen-blanc'} className={buttonClasses('primary', 'min-h-11 text-petit')}>
                Passer l’examen blanc gratuit · 40 questions, 45 minutes
              </Link>
              {toReview > 0 && slug && (
                <Link href={`/entrainement/${slug}/revisions`} className={buttonClasses('secondary', 'min-h-11 text-petit')}>
                  Revoir mes {plural(toReview, 'question manquée', 'questions manquées')}
                </Link>
              )}
              {topic && slug && (
                <Link href={`/entrainement/${slug}/${topic.slug}`} className={buttonClasses('secondary', 'min-h-11 text-petit')}>
                  Thème suivant : {topic.title}
                </Link>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex min-h-11 flex-none items-center self-end rounded-md px-3 text-petit font-bold text-sapin-700 underline underline-offset-4 sm:self-start"
        >
          Fermer
        </button>
      </div>
    </section>
  );
}
