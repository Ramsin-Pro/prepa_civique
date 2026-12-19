import type { ReactNode } from 'react';

/**
 * Progression d'un thème, avec les mots du site (audit du 21/11/2026, R4) :
 * - « retenues » (ocre) : réussies encore après quelques jours ;
 * - « réussies » (vert) : justes à la dernière réponse, visibles dès le premier jour ;
 * - « vues » (vert clair) : déjà vues, pas encore réussies ;
 * - le reste : pas encore vues.
 * `known` est facultatif pour les appels anciens : sans lui, seules les questions retenues sont pleines.
 */
export function MasteryBar({
  total,
  seen,
  mastered,
  known,
  label,
}: {
  total: number;
  seen: number;
  mastered: number;
  known?: number;
  label: string;
}) {
  const succeeded = Math.max(known ?? mastered, mastered);
  const percent = (value: number) => (total > 0 ? `${(Math.min(value, total) / total) * 100}%` : '0%');
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={succeeded}
      aria-valuetext={`${succeeded} réussies sur ${total}, dont ${mastered} retenues`}
      className="relative h-2.5 overflow-hidden rounded-full bg-ligne"
    >
      <span className="absolute inset-y-0 left-0 rounded-full bg-sapin-100" style={{ width: percent(seen) }} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-sapin-500" style={{ width: percent(succeeded) }} />
      <span className="absolute inset-y-0 left-0 rounded-full bg-ocre-500" style={{ width: percent(mastered) }} />
    </div>
  );
}

/** Légende des barres de progression, à afficher une fois par liste. */
export function MasteryLegend({ className = '' }: { className?: string }) {
  return (
    <p className={`flex flex-wrap items-center gap-x-4 gap-y-1 text-petit text-encre-doux ${className}`}>
      <LegendDot className="bg-ocre-500">retenues</LegendDot>
      <LegendDot className="bg-sapin-500">réussies</LegendDot>
      <LegendDot className="bg-sapin-100">déjà vues</LegendDot>
      <LegendDot className="bg-ligne">pas encore vues</LegendDot>
    </p>
  );
}

function LegendDot({ className, children }: { className: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true" className={`size-3 rounded-full ${className}`} />
      {children}
    </span>
  );
}

/** La phrase qui explique « retenue », une fois par page. */
export const RETAINED_EXPLANATION =
  'Une question est « réussie » quand votre dernière réponse est juste. Elle devient « retenue » quand vous la réussissez encore après quelques jours : c’est pour cela que le site vous la repose.';
