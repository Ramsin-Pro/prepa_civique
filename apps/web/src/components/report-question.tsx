'use client';

import { useState, type FormEvent } from 'react';
import { errorMessage, send } from '@/lib/client';
import { buttonClasses } from './button';

const REPORT_REASONS = [
  { value: 'WRONG_ANSWER', label: 'La réponse me semble fausse' },
  { value: 'UNCLEAR_STATEMENT', label: 'La question n’est pas claire' },
  { value: 'WRONG_SOURCE', label: 'La source est incorrecte' },
  { value: 'OTHER', label: 'Autre problème' },
];

/** Signaler une erreur (E08) : remonte au back-office. */
export function ReportQuestion({ questionId }: { questionId: number }) {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const [reason, setReason] = useState(REPORT_REASONS[0]!.value);
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (status === 'sending') return;
    setStatus('sending');
    try {
      await send('POST', `/api/questions/${questionId}/reports`, {
        reason,
        message: message.trim() || undefined,
      });
      setStatus('sent');
    } catch (caught) {
      // Le texte saisi reste dans le champ : la personne peut renvoyer sans tout réécrire.
      setError(errorMessage(caught));
      setStatus('error');
    }
  }

  if (status === 'sent') {
    return (
      <p role="status" className="border-t border-ligne bg-papier px-5 py-3 text-petit text-encre-doux">
        Merci, votre signalement a été transmis à l’équipe de relecture.
      </p>
    );
  }

  return (
    <details className="border-t border-ligne bg-papier px-4 text-petit sm:px-5 open:pb-3">
      <summary className="flex min-h-11 cursor-pointer items-center text-encre-doux underline-offset-4 hover:text-sapin-700 hover:underline">
        Signaler une erreur dans cette question
      </summary>
      <form method="post" onSubmit={submit} className="mt-2 grid gap-3">
        <label className="grid gap-1">
          <span className="font-bold">Quel est le problème ?</span>
          <select
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            className="min-h-12 rounded-lg border-2 border-ligne bg-white px-3"
          >
            {REPORT_REASONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="font-bold">
            Précisions <span className="font-normal text-encre-doux">(facultatif, sans information personnelle)</span>
          </span>
          <textarea
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            maxLength={1000}
            rows={3}
            className="rounded-lg border-2 border-ligne bg-white px-3 py-2"
          />
        </label>
        {status === 'error' && (
          <p role="alert" className="text-brique-700">
            L’envoi n’a pas abouti. {error}
          </p>
        )}
        <div>
          <button type="submit" disabled={status === 'sending'} className={buttonClasses('secondary', 'text-petit')}>
            {status === 'sending' ? 'Envoi…' : 'Envoyer le signalement'}
          </button>
        </div>
      </form>
    </details>
  );
}
