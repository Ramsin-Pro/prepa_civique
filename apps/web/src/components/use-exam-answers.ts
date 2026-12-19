'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RequestError, isAborted, send } from '@/lib/client';
import { withRetry } from '@/lib/retry';
import type { AnswerId, ExamView } from '@/lib/types';
import type { Problem } from './request-problem';

// Réponses d'un examen blanc, enregistrées une par une sur le serveur (PUT, qui remplace la réponse précédente).
// Une réponse choisie pendant une coupure reste affichée, gardée sur l'appareil, et part dès que possible : dans
// l'ordre, une seule demande à la fois, et seulement la dernière réponse choisie pour chaque question. Un rechargement
// de la page renvoie les réponses qui n'étaient pas encore enregistrées.

type Answers = Record<number, AnswerId | null>;
type Stored = {
  v: 1;
  savedAt: number;
  pending: Record<string, AnswerId | null>;
};

/** Au-delà, une réponse gardée sur l'appareil est oubliée (l'examen est terminé depuis longtemps). */
const STORE_MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000;
/** Nouvel essai de fond quand les essais automatiques ont échoué alors que l'appareil est en ligne. */
const BACKGROUND_RETRY_MS = 15_000;

const SESSION_LOST =
  'Vos réponses ne peuvent plus être enregistrées : votre session a peut-être expiré. Reconnectez-vous pour reprendre l’examen. Vos réponses sont gardées sur ce téléphone.';

const storageKey = (examId: string) => `repere:examen:${examId}`;

/** Réponses gardées sur l'appareil pour cet examen, limitées aux questions et propositions de l'examen. */
function readPending(exam: ExamView): Map<number, AnswerId | null> {
  const pending = new Map<number, AnswerId | null>();
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(exam.id)) ?? 'null') as Stored | null;
    if (!stored || stored.v !== 1 || typeof stored.savedAt !== 'number' || Date.now() - stored.savedAt > STORE_MAX_AGE_MS) return pending;
    for (const [key, answerId] of Object.entries(stored.pending ?? {})) {
      const question = exam.questions.find((candidate) => candidate.id === Number(key));
      if (!question) continue;
      if (answerId === null || question.answers.some((answer) => answer.id === answerId)) pending.set(question.id, answerId);
    }
  } catch {
    // stockage indisponible ou abîmé : rien à renvoyer
  }
  return pending;
}

function writePending(examId: string, pending: Map<number, AnswerId | null>) {
  try {
    if (pending.size === 0) localStorage.removeItem(storageKey(examId));
    else
      localStorage.setItem(
        storageKey(examId),
        JSON.stringify({
          v: 1,
          savedAt: Date.now(),
          pending: Object.fromEntries(pending),
        } satisfies Stored),
      );
  } catch {
    // stockage indisponible : les réponses restent en mémoire, et partent tant que la page est ouverte
  }
}

/** Les réponses gardées pour un examen terminé n'ont plus d'usage. */
export function forgetExamAnswers(examId: string) {
  try {
    localStorage.removeItem(storageKey(examId));
  } catch {
    // rien à effacer
  }
}

export type ExamAnswers = {
  /** Réponse affichée pour chaque question (enregistrée ou en attente d'envoi). */
  answers: Answers;
  /** Nombre de réponses pas encore enregistrées par le serveur. */
  unsaved: number;
  /** Envoi en difficulté : attente de la connexion, nouvel essai, ou échec. */
  problem: Problem | null;
  choose: (questionId: number, answerId: AnswerId) => void;
  /** Relance l'envoi tout de suite (bouton « Réessayer »). */
  retry: () => void;
  /**
   * Envoie tout ce qui attend. Résout `saved` quand tout est enregistré, `time_over` si le serveur refuse parce que le
   * temps est écoulé (les réponses en attente sont alors perdues, et comptées dans `lost`). Rejette après un échec.
   */
  flush: (signal?: AbortSignal) => Promise<{ outcome: 'saved' | 'time_over'; lost: number }>;
};

export function useExamAnswers(exam: ExamView, onTimeOver: () => void): ExamAnswers {
  const serverAnswers = useRef<Answers>(Object.fromEntries(exam.questions.map((question) => [question.id, question.answerId])));
  const pending = useRef<Map<number, AnswerId | null> | null>(null);
  pending.current ??= readPending(exam);
  const [answers, setAnswers] = useState<Answers>(() => ({
    ...serverAnswers.current,
    ...Object.fromEntries(pending.current!),
  }));
  const [unsaved, setUnsaved] = useState(() => pending.current!.size);
  const [problem, setProblem] = useState<Problem | null>(null);
  const running = useRef(false);
  const alive = useRef<AbortController | null>(null);
  const waiters = useRef<
    {
      resolve: (value: { outcome: 'saved' | 'time_over'; lost: number }) => void;
      reject: (error: unknown) => void;
    }[]
  >([]);
  const onTimeOverRef = useRef(onTimeOver);
  onTimeOverRef.current = onTimeOver;

  const settle = useCallback((result: { outcome: 'saved' | 'time_over'; lost: number } | { error: unknown }) => {
    const list = waiters.current;
    waiters.current = [];
    for (const waiter of list) {
      if ('error' in result) waiter.reject(result.error);
      else waiter.resolve(result);
    }
  }, []);

  const pump = useCallback(async () => {
    const queue = pending.current!;
    const signal = alive.current?.signal;
    if (running.current || !signal || signal.aborted) return;
    running.current = true;
    setProblem((current) => (current?.kind === 'error' ? null : current));
    try {
      while (queue.size > 0) {
        const [questionId, answerId] = queue.entries().next().value!;
        try {
          await withRetry(
            (retrySignal) => send('PUT', `/api/exams/${encodeURIComponent(exam.id)}/answers/${questionId}`, { answerId }, { signal: retrySignal }),
            {
              signal,
              onRetry: ({ offline }) => setProblem({ kind: 'waiting', offline }),
            },
          );
          serverAnswers.current[questionId] = answerId;
          // Une autre réponse choisie entre-temps reste dans la file : elle part au tour suivant.
          if (queue.get(questionId) === answerId) queue.delete(questionId);
        } catch (error) {
          if (isAborted(error)) return;
          if (error instanceof RequestError && error.status === 409) {
            // Temps écoulé ou examen déjà terminé (autre onglet) : ces réponses ne peuvent plus être enregistrées.
            const lost = queue.size;
            queue.clear();
            writePending(exam.id, queue);
            setUnsaved(0);
            setProblem(null);
            settle({ outcome: 'time_over', lost });
            onTimeOverRef.current();
            return;
          }
          if (error instanceof RequestError && error.kind === 'http' && error.status === 400) {
            // Réponse refusée (proposition inconnue) : on revient à la réponse enregistrée pour cette question.
            queue.delete(questionId);
            setAnswers((current) => ({
              ...current,
              [questionId]: serverAnswers.current[questionId] ?? null,
            }));
            setProblem({ kind: 'error', error });
            continue;
          }
          // Panne qui dure, ou session expirée (404 : l'examen n'est plus rattaché à ce navigateur) : les réponses restent
          // gardées sur l'appareil, et repartent au prochain essai ou après reconnexion.
          const shown = error instanceof RequestError && error.status === 404 ? new RequestError(401, 'unauthenticated', SESSION_LOST) : error;
          setProblem({ kind: 'error', error: shown });
          settle({ error: shown });
          return;
        } finally {
          writePending(exam.id, queue);
          setUnsaved(queue.size);
        }
      }
      setProblem(null);
      settle({ outcome: 'saved', lost: 0 });
    } finally {
      running.current = false;
      const current = alive.current;
      // Envoi arrêté par un ancien signal (double effet du mode strict) alors que la page est toujours là, ou fin de
      // tour juste après une nouvelle demande d'envoi : on repart pour ne rien laisser en attente.
      if (current && !current.signal.aborted && (current.signal !== signal || waiters.current.length > 0)) {
        if (queue.size > 0) void pump();
        else settle({ outcome: 'saved', lost: 0 });
      }
    }
  }, [exam.id, settle]);

  // Ouverture : les réponses restées sur l'appareil (page rechargée pendant une coupure) repartent.
  useEffect(() => {
    const controller = new AbortController();
    alive.current = controller;
    void pump();
    // Retour de la connexion : on relance, même après un échec.
    const relaunch = () => void pump();
    window.addEventListener('online', relaunch);
    return () => {
      controller.abort();
      window.removeEventListener('online', relaunch);
    };
  }, [pump]);

  // Échec alors que l'appareil semble en ligne (serveur en panne quelques instants) : nouvel essai de fond.
  useEffect(() => {
    if (problem?.kind !== 'error' || unsaved === 0) return;
    const timer = setTimeout(() => void pump(), BACKGROUND_RETRY_MS);
    return () => clearTimeout(timer);
  }, [problem, unsaved, pump]);

  const choose = useCallback(
    (questionId: number, answerId: AnswerId) => {
      const queue = pending.current!;
      setAnswers((current) => ({ ...current, [questionId]: answerId }));
      if (!queue.has(questionId) && serverAnswers.current[questionId] === answerId) return;
      queue.set(questionId, answerId);
      writePending(exam.id, queue);
      setUnsaved(queue.size);
      void pump();
    },
    [exam.id, pump],
  );

  const flush = useCallback(
    (signal?: AbortSignal) => {
      if (pending.current!.size === 0 && !running.current) return Promise.resolve({ outcome: 'saved' as const, lost: 0 });
      return new Promise<{ outcome: 'saved' | 'time_over'; lost: number }>((resolve, reject) => {
        waiters.current.push({ resolve, reject });
        signal?.addEventListener('abort', () => reject(new RequestError(0, null, 'Demande annulée.', {}, 'aborted')), { once: true });
        void pump();
      });
    },
    [pump],
  );

  return { answers, unsaved, problem, choose, retry: () => void pump(), flush };
}
