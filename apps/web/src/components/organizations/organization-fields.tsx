'use client';

import { useId } from 'react';
import { inputClasses } from '@/components/form';
import { organizationKindLabel } from '@/lib/labels';
import { INVITATION_CODE } from '@/lib/navigation';
import type { OrganizationKind } from '@/lib/types';

/** Liste déroulante de la charte, avec son libellé et son erreur. */
export function SelectField({
  label,
  value,
  onChange,
  options,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  error?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-erreur` : undefined}
        className={`${inputClasses} mt-1.5`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-erreur`} className="mt-1 text-petit font-bold text-brique-700">
          {error}
        </p>
      )}
    </div>
  );
}

export function KindField({ kinds, value, onChange, error }: { kinds: OrganizationKind[]; value: string; onChange: (value: string) => void; error?: string }) {
  return (
    <SelectField
      label="Type de structure"
      value={value}
      onChange={onChange}
      options={kinds.map((kind) => ({ value: kind, label: organizationKindLabel[kind] ?? kind }))}
      error={error}
    />
  );
}

/**
 * Lien d'invitation gardé dans le navigateur le temps de créer son compte et de confirmer son adresse : 2 jours au plus
 * (le lien de confirmation vaut 48 heures), puis oublié. La déconnexion l'efface aussi (espace « repere: »).
 */
export const PENDING_INVITATION_KEY = 'repere:invitation';
const PENDING_INVITATION_MS = 2 * 24 * 60 * 60 * 1000;

export function rememberInvitation(code: string | null) {
  try {
    if (code && INVITATION_CODE.test(code)) window.localStorage.setItem(PENDING_INVITATION_KEY, JSON.stringify({ code, savedAt: Date.now() }));
    else window.localStorage.removeItem(PENDING_INVITATION_KEY);
  } catch {
    // Stockage indisponible (navigation privée) : la personne rouvrira simplement le lien.
  }
}

export function pendingInvitation(): string | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PENDING_INVITATION_KEY) ?? 'null') as { code?: unknown; savedAt?: unknown } | null;
    const valid =
      saved && typeof saved.code === 'string' && INVITATION_CODE.test(saved.code) && typeof saved.savedAt === 'number' && Date.now() - saved.savedAt <= PENDING_INVITATION_MS;
    if (!valid) {
      // Ancien format (code seul), trop ancien ou abîmé : oublié.
      if (saved !== null) window.localStorage.removeItem(PENDING_INVITATION_KEY);
      return null;
    }
    return saved.code as string;
  } catch {
    return null;
  }
}
