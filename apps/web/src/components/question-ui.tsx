import { Fragment, useId, type ReactNode } from 'react';
import { formatDate, questionTypeLabel } from '@/lib/labels';
import { externalUrl } from '@/lib/navigation';
import type { GlossaryEntry, QuestionType, SourceRef } from '@/lib/types';
import { CheckIcon, SourceIcon } from './icons';

// Éléments communs à l'entraînement et à l'examen blanc.

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dimmed';

export function optionClasses(state: OptionState): string {
  const base =
    'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-courant transition-colors has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ocre-500 has-[input:disabled]:cursor-default';
  // Les réponses écartées passent en encre douce plutôt qu'en transparence : le texte reste lisible (charte §5).
  const tones: Record<OptionState, string> = {
    idle: 'border-ligne bg-white hover:border-sapin-500',
    selected: 'border-sapin-700 bg-sapin-50',
    correct: 'border-sapin-500 bg-sapin-50',
    wrong: 'border-brique-700 bg-brique-100',
    dimmed: 'border-ligne bg-white text-encre-doux',
  };
  return `${base} ${tones[state]}`;
}

export function AnswerLetter({ state, position }: { state: OptionState; position: number }) {
  const tones: Record<OptionState, string> = {
    idle: 'border-ligne',
    selected: 'border-sapin-700 bg-sapin-700 text-white',
    correct: 'border-sapin-500 bg-sapin-500 text-white',
    wrong: 'border-brique-700 bg-brique-700 text-white',
    dimmed: 'border-ligne',
  };
  return (
    <span
      aria-hidden="true"
      className={`grid size-8 flex-none place-items-center rounded-full border-2 text-petit leading-none font-bold ${tones[state]}`}
    >
      {state === 'correct' ? <CheckIcon className="size-4" /> : LETTERS[position]}
    </span>
  );
}

export function TypeTag({ type }: { type: QuestionType }) {
  const tone =
    type === 'OFFICIAL_KNOWLEDGE'
      ? 'bg-sapin-50 text-sapin-700'
      : type === 'ORIGINAL_SITUATION'
        ? 'bg-prune-100 text-prune-700'
        : 'bg-ocre-100 text-ocre-700';
  return <span className={`rounded-md px-2 py-0.5 text-petit font-bold ${tone}`}>{questionTypeLabel[type]}</span>;
}

/** Signalé en développement seulement : un brouillon n'est jamais visible en production (cahier §7). */
export function DraftTag() {
  return (
    <span
      title="Contenu en cours de relecture par l’équipe éditoriale. Visible en développement uniquement."
      className="rounded-md border border-dashed border-ocre-500 px-2 py-0.5 text-petit font-bold text-ocre-700"
    >
      Brouillon à relire
    </span>
  );
}

export function SourceLine({ prefix, source, verifiedAt }: { prefix: string; source: SourceRef; verifiedAt?: string | null }) {
  // Adresse venue du back-office : seulement http ou https, sinon le libellé sans lien.
  const href = externalUrl(source.url);
  return (
    <p className="flex items-start gap-1.5 text-petit leading-snug text-encre-doux">
      <SourceIcon className="mt-1 size-3.5 flex-none" />
      <span>
        {prefix}{' '}
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-sapin-700">
            {source.label}
          </a>
        ) : (
          source.label
        )}
        {verifiedAt && ` · vérifiée le ${formatDate(verifiedAt)}`}
      </span>
    </p>
  );
}

/** Les mots difficiles de la question, expliqués simplement (charte éditoriale §6). */
export function GlossaryList({ entries, title = 'Mots expliqués' }: { entries: readonly GlossaryEntry[]; title?: string }) {
  if (entries.length === 0) return null;
  return (
    <details className="group rounded-xl border border-ligne bg-papier px-4 text-petit open:pb-3">
      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-encre-doux marker:text-ocre-500 hover:text-sapin-700">
        {title} ({entries.length})
      </summary>
      <dl className="mt-1 grid gap-2">
        {entries.map((entry) => (
          <div key={entry.term}>
            <dt className="font-bold first-letter:uppercase">{entry.term}</dt>
            <dd className="text-encre-doux">{entry.definition}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

// ─── Mots du lexique repérés dans un texte ──────────────────────────────────

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Même longueur avant et après : les positions trouvées dans le texte normalisé valent pour le texte d'origine.
const normalizeApostrophes = (text: string) => text.replace(/[’ʼ]/g, "'");

type Segment = { text: string; entry?: GlossaryEntry };

/**
 * Découpe un texte autour des mots du lexique, avec la même règle que l'API (mot entier, insensible à la casse,
 * pluriel en -s ou -x). Chaque mot n'est repéré qu'une fois, les expressions longues d'abord.
 */
export function glossarySegments(text: string, entries: readonly GlossaryEntry[]): Segment[] {
  const haystack = normalizeApostrophes(text);
  const found: { start: number; end: number; entry: GlossaryEntry }[] = [];
  for (const entry of [...entries].sort((a, b) => b.term.length - a.term.length)) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(normalizeApostrophes(entry.term))}(?:s|x)?(?![\\p{L}\\p{N}])`, 'giu');
    for (const match of haystack.matchAll(pattern)) {
      const start = match.index;
      const end = start + match[0].length;
      if (found.some((other) => start < other.end && end > other.start)) continue;
      found.push({ start, end, entry });
      break;
    }
  }
  found.sort((a, b) => a.start - b.start);
  const segments: Segment[] = [];
  let cursor = 0;
  for (const { start, end, entry } of found) {
    if (start > cursor) segments.push({ text: text.slice(cursor, start) });
    segments.push({ text: text.slice(start, end), entry });
    cursor = end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}

/** Les mots du lexique présents dans au moins un des textes. */
export function glossaryTermsIn(texts: readonly string[], entries: readonly GlossaryEntry[]): Set<string> {
  const present = new Set<string>();
  for (const text of texts) for (const segment of glossarySegments(text, entries)) if (segment.entry) present.add(segment.entry.term);
  return present;
}

/**
 * Texte dont les mots du lexique sont soulignés en pointillé : un toucher ouvre leur définition juste en dessous
 * (`GlossaryDefinition`). Le mot ouvert est tenu par le parent, pour n'en montrer qu'un à la fois.
 */
export function GlossaryText({
  text,
  entries,
  openTerm,
  onToggle,
  definitionId,
}: {
  text: string;
  entries: readonly GlossaryEntry[];
  openTerm: string | null;
  onToggle: (term: string) => void;
  /** Identifiant de la zone de définition, reliée aux mots par `aria-controls`. */
  definitionId: string;
}) {
  return (
    <>
      {glossarySegments(text, entries).map((segment, position) =>
        segment.entry ? (
          <button
            key={position}
            type="button"
            onClick={() => onToggle(segment.entry!.term)}
            aria-expanded={openTerm === segment.entry.term}
            aria-controls={definitionId}
            className="cursor-help text-left font-[inherit] underline decoration-sapin-500 decoration-dotted decoration-2 underline-offset-4 hover:text-sapin-700"
          >
            {segment.text}
          </button>
        ) : (
          <Fragment key={position}>{segment.text}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * Définition d'un mot du lexique, ouverte depuis le texte. Faite de `span` pour pouvoir se placer dans la légende
 * d'un groupe de réponses, sous l'énoncé ; la zone reste en place pour être annoncée.
 */
export function GlossaryDefinition({
  id,
  entry,
  onClose,
  className = '',
}: {
  id: string;
  entry: GlossaryEntry | null;
  onClose: () => void;
  className?: string;
}) {
  const titleId = useId();
  return (
    <span id={id} aria-live="polite" className={`block empty:hidden ${className}`}>
      {entry && (
        <span
          role="note"
          aria-labelledby={titleId}
          className="flex items-start gap-2 rounded-xl border border-ligne bg-papier py-1 pl-4 pr-1 text-petit font-normal"
        >
          <span className="flex-1 py-2.5">
            <strong id={titleId} className="inline-block first-letter:uppercase">
              {entry.term}
            </strong>{' '}
            : {entry.definition}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 flex-none items-center px-3 font-bold text-sapin-700 underline-offset-4 hover:underline"
          >
            Fermer
          </button>
        </span>
      )}
    </span>
  );
}

// ─── Mises en situation ─────────────────────────────────────────────────────

/**
 * Une mise en situation se lit comme une petite scène (audit du 21/11/2026, R10) : ce qui se passe, puis la question.
 * Le texte n'est jamais réécrit : on coupe seulement avant la dernière phrase interrogative. Sans coupure nette, rien.
 * Commun à l'entraînement, à l'examen blanc et à sa correction.
 */
export function splitScene(statement: string): { context: string; ask: string } | null {
  const match = /^([\s\S]*[.!…»])\s+([^.!?…]+\?)\s*$/.exec(statement.trim());
  if (!match) return null;
  const context = match[1]!.trim();
  const ask = match[2]!.trim();
  return context.length >= 20 ? { context, ask } : null;
}

/**
 * L'énoncé d'une question : pour une mise en situation découpable, « La situation » puis « La question », sinon le texte
 * tel quel. `render` met en forme chaque morceau (mots du lexique soulignés à l'entraînement, texte brut à l'examen).
 */
export function StatementText({
  statement,
  type,
  render = (text) => text,
}: {
  statement: string;
  type: QuestionType;
  render?: (text: string) => ReactNode;
}) {
  const scene = type === 'ORIGINAL_SITUATION' ? splitScene(statement) : null;
  if (!scene) return <>{render(statement)}</>;
  return (
    <>
      <span className="block text-petit font-bold uppercase tracking-[0.06em] text-ocre-700">La situation</span>
      <span className="mt-1 block font-normal">{render(scene.context)}</span>
      <span className="mt-3 block text-petit font-bold uppercase tracking-[0.06em] text-ocre-700">La question</span>
      <span className="mt-1 block">{render(scene.ask)}</span>
    </>
  );
}
