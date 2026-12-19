'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { RequestError, errorMessage } from '@/lib/client';
import { safeNext } from '@/lib/navigation';
import { buttonClasses } from './button';

// Ce que la page montre quand une demande au serveur n'aboutit pas : pendant les nouveaux essais automatiques, un
// message calme (role=status) ; après l'échec, le message (role=alert) et une action. Jamais d'écran blanc.

export type Problem =
  /** Nouveaux essais en cours : hors ligne, on attend la connexion ; en ligne, on réessaie dans quelques secondes. */
  { kind: 'waiting'; offline: boolean } | { kind: 'error'; error: unknown };

/** Session expirée (401) : la personne se reconnecte et revient sur la page. */
export const isSessionExpired = (error: unknown) => error instanceof RequestError && error.status === 401;

export function RequestProblem({
  problem,
  waitingText,
  onRetry,
  retryLabel = 'Réessayer',
  actions,
  className = '',
}: {
  problem: Problem;
  /** Ce qui va se passer pendant l'attente, par exemple « Votre réponse sera envoyée dès le retour de la connexion. » */
  waitingText: string;
  onRetry?: () => void;
  retryLabel?: string;
  /** Actions propres à la page (passer la question, voir le Premium…), après « Réessayer ». */
  actions?: ReactNode;
  className?: string;
}) {
  const pathname = usePathname();

  if (problem.kind === 'waiting') {
    return (
      <div role="status" className={`rounded-xl border border-ocre-500/40 bg-ocre-100 px-4 py-3 text-petit ${className}`}>
        <p>
          <strong>{problem.offline ? 'Pas de connexion internet.' : 'La connexion est instable.'}</strong> {waitingText}
        </p>
        {/* En ligne, on peut relancer tout de suite plutôt que d'attendre le prochain essai automatique. */}
        {!problem.offline && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-1 inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4"
          >
            Réessayer maintenant
          </button>
        )}
      </div>
    );
  }

  const expired = isSessionExpired(problem.error);
  const login = `/connexion?suite=${encodeURIComponent(safeNext(pathname, '/entrainement'))}`;
  return (
    <div role="alert" className={`rounded-xl border border-brique-200 bg-brique-100 px-4 py-3 text-petit ${className}`}>
      <p>{errorMessage(problem.error)}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {expired ? (
          <Link href={login} className={buttonClasses('secondary', 'text-petit')}>
            Me reconnecter
          </Link>
        ) : (
          onRetry && (
            <button type="button" onClick={onRetry} className={buttonClasses('secondary', 'text-petit')}>
              {retryLabel}
            </button>
          )
        )}
        {actions}
      </div>
    </div>
  );
}
