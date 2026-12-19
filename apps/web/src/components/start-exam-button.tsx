'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { RequestError, errorMessage, getJson, send } from '@/lib/client';
import type { ExamHistory, ExamMode, ExamOptions } from '@/lib/types';
import { buttonClasses } from './button';

/** Un examen commencé il y a moins longtemps que ça, juste après une coupure, est celui que l'on vient de demander.
 * (L'API rend aussi l'examen ouvert si on redemande le même départ : cette recherche évite simplement d'afficher une erreur.) */
const JUST_STARTED_MS = 3 * 60 * 1000;

/**
 * Démarrage explicite de l'examen blanc (E10) : le chronomètre ne part qu'au clic. Le mode et ses réglages sont envoyés
 * au départ ; le serveur fixe la fin du temps et ils ne changent plus (décision n° 34).
 *
 * Coupure pendant le démarrage : l'examen a peut-être été créé sans que la réponse arrive. Avant de proposer de
 * réessayer (ce qui en créerait un second et utiliserait l'examen gratuit), on cherche un examen tout juste commencé.
 */
export function StartExamButton({ pathSlug, mode = 'real', options }: { pathSlug: string; mode?: ExamMode; options?: ExamOptions }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [premiumRequired, setPremiumRequired] = useState(false);
  // Examen déjà ouvert avec d'autres réglages (409 exam_in_progress) : on propose de le reprendre.
  const [resumeId, setResumeId] = useState<string | null>(null);
  // Un seul démarrage à la fois, même avec deux touchers rapides.
  const inFlight = useRef(false);

  /** Examen en cours pour ce parcours (`recent` : seulement s'il vient d'être commencé), ou null. */
  async function activeExam(recent: boolean): Promise<string | null> {
    try {
      const history = await getJson<ExamHistory>(`/api/exams?${new URLSearchParams({ path: pathSlug })}`, { timeoutMs: 10_000 });
      const active = history.active;
      if (!active) return null;
      return !recent || Date.now() - new Date(active.startedAt).getTime() < JUST_STARTED_MS ? active.id : null;
    } catch {
      return null;
    }
  }

  async function start() {
    if (inFlight.current) return;
    inFlight.current = true;
    setStarting(true);
    setError(null);
    setPremiumRequired(false);
    setResumeId(null);
    try {
      const exam = await send<{ id: string }>(
        'POST',
        '/api/exams',
        mode === 'custom' ? { path: pathSlug, mode, options } : { path: pathSlug, mode },
        // Le tirage de 40 questions peut prendre quelques secondes sur un serveur chargé.
        { timeoutMs: 25_000 },
      );
      router.push(`/examen-blanc/${exam.id}`);
    } catch (caught) {
      if (caught instanceof RequestError && caught.kind !== 'http') {
        const found = await activeExam(true);
        if (found) {
          router.push(`/examen-blanc/${found}`);
          return;
        }
      }
      // Session terminée entre-temps : la page se recharge et propose de créer un compte ou de se connecter.
      if (caught instanceof RequestError && caught.code === 'account_required') router.refresh();
      setPremiumRequired(caught instanceof RequestError && caught.code === 'premium_required');
      if (caught instanceof RequestError && caught.code === 'exam_in_progress') {
        const open = await activeExam(false);
        if (open) {
          setResumeId(open);
          setError('Vous avez déjà un examen blanc en cours.');
          setStarting(false);
          inFlight.current = false;
          return;
        }
      }
      setError(errorMessage(caught));
      setStarting(false);
      inFlight.current = false;
    }
  }

  return (
    <div className="grid gap-3">
      {/* Sur téléphone, le bouton prend toute la largeur : une cible large, facile à toucher. */}
      <button type="button" onClick={start} disabled={starting} className={buttonClasses('primary', 'w-full sm:w-auto sm:justify-self-start')}>
        {starting ? 'Préparation de l’examen…' : 'Commencer l’examen blanc'}
      </button>
      <div role="alert">
        {error && (
          <p className="text-petit text-brique-700">
            {error}{' '}
            {premiumRequired && (
              <Link href="/tarifs" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                Voir le pass Premium
              </Link>
            )}
            {resumeId && (
              <Link href={`/examen-blanc/${resumeId}`} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
                Reprendre l’examen en cours
              </Link>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
