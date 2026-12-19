'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { buttonClasses } from '@/components/button';
import { send } from '@/lib/client';
import { SERVICE_UNAVAILABLE } from '@/lib/errors';

/**
 * Date de l'examen, saisie sur place dans « Mon rythme » (audit du 21/11/2026, R9), sans passer par « Mon compte ».
 * Elle sert seulement à proposer un rythme : jamais une prédiction de réussite.
 */
export function ExamDateForm({ initial }: { initial: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(initial?.slice(0, 10) ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await send('PATCH', '/api/account', { examDate: value || null });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : SERVICE_UNAVAILABLE);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form method="post" onSubmit={save} className="mt-4 grid gap-2">
      <label htmlFor="date-examen" className="text-petit font-bold">
        Date de mon examen
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="date-examen"
          type="date"
          min={today}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className="min-h-12 rounded-bouton border-2 border-ligne bg-white px-3"
        />
        <button type="submit" disabled={saving} className={buttonClasses('secondary', 'min-h-12')}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-petit text-brique-700">
          {error}
        </p>
      )}
    </form>
  );
}
