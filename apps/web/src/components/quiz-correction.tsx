'use client';

import Link from 'next/link';
import { useId, useState, type Ref } from 'react';
import type { AnswerId, CheckResult, GlossaryEntry, PublicQuestion } from '@/lib/types';
import { CheckIcon } from './icons';
import { GlossaryDefinition, GlossaryText, SourceLine, type OptionState } from './question-ui';
import { SpeakButton } from './speak-button';

// Correction d'une question d'entraînement (R2), séparée de components/quiz.tsx pour garder la série lisible.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Première phrase de l'explication, puis le reste (coupé à l'affichage, sans champ nouveau). */
function splitExplanation(text: string): [string, string] {
  const match = /^([\s\S]{15,}?[.!?…])\s+(?=[«"A-ZÀ-ÖØ-Þ])/u.exec(text);
  if (!match) return [text, ''];
  return [match[1]!, text.slice(match[0].length)];
}

/**
 * Correction en deux temps (R2) : un bandeau court, seul élément coloré, puis « Pourquoi ? » sur fond blanc,
 * avec la première phrase de l'explication et la suite à un toucher. Les sources et le rappel viennent en pied.
 */
export function Correction({
  question,
  result,
  correctText,
  glossary,
  bannerRef,
  showTopic,
}: {
  question: PublicQuestion;
  result: CheckResult;
  correctText: string | undefined;
  glossary: readonly GlossaryEntry[];
  bannerRef: Ref<HTMLDivElement>;
  /** Série de plusieurs thèmes : le thème de la question est rappelé en pied. */
  showTopic: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [openTerm, setOpenTerm] = useState<string | null>(null);
  const [first, rest] = splitExplanation(result.explanation);
  const definitionId = useId();
  const titleId = useId();

  return (
    <div className="grid gap-3">
      <div
        ref={bannerRef}
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 ${result.correct ? 'border-sapin-100 bg-sapin-50' : 'border-ocre-500/40 bg-ocre-100'}`}
      >
        {result.correct ? (
          <>
            <span aria-hidden="true" className="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-sapin-500 text-white">
              <CheckIcon className="size-3.5" />
            </span>
            <p className="text-[1.0625rem] font-bold text-sapin-700">Bonne réponse</p>
          </>
        ) : (
          <p>
            <strong>Pas encore.</strong> La bonne réponse est : <strong>{correctText}</strong>
          </p>
        )}
      </div>

      <section aria-labelledby={titleId} className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={titleId} className="font-texte text-[1.0625rem] font-bold tracking-normal">
            Pourquoi ?
          </h3>
          {/* L'audio lit toujours l'explication entière, même repliée. */}
          <SpeakButton
            text={`${correctText ? `La bonne réponse est : ${correctText}. ` : ''}${result.explanation}`}
            src={`/api/speech/correction/${question.id}`}
            label="Écouter l’explication"
            rate={false}
          />
        </div>
        <p>
          <GlossaryText
            text={expanded || !rest ? result.explanation : first}
            entries={glossary}
            openTerm={openTerm}
            onToggle={(term) => setOpenTerm((current) => (current === term ? null : term))}
            definitionId={definitionId}
          />
        </p>
        <GlossaryDefinition id={definitionId} entry={glossary.find((entry) => entry.term === openTerm) ?? null} onClose={() => setOpenTerm(null)} />
        {rest && (
          <div>
            <button
              type="button"
              onClick={() => setExpanded((open) => !open)}
              aria-expanded={expanded}
              className="-ml-1 inline-flex min-h-11 items-center px-1 text-petit font-bold text-sapin-700 underline underline-offset-4"
            >
              {expanded ? 'Réduire' : 'Lire la suite de l’explication'}
            </button>
          </div>
        )}
      </section>

      <div className="grid gap-1.5 border-t border-ligne pt-3 text-petit text-encre-doux">
        {showTopic && <p>Thème : {question.topic.title}</p>}
        {result.answerSource && <SourceLine prefix="Source de la réponse :" source={result.answerSource} verifiedAt={result.verifiedAt} />}
        {question.statementSource && <SourceLine prefix="Énoncé repris de la" source={question.statementSource} />}
        {result.sheet && (
          <p>
            Pour aller plus loin :{' '}
            <Link href={`/fiches/${result.sheet.slug}`} className="font-bold text-sapin-700 underline underline-offset-4">
              fiche « {result.sheet.title} »
            </Link>
          </p>
        )}
        <p>{reviewMessage(result)}</p>
      </div>
    </div>
  );
}

export function optionState(answerId: AnswerId, selected: AnswerId | null, result: CheckResult | null): OptionState {
  if (!result) return selected === answerId ? 'selected' : 'idle';
  if (answerId === result.correctAnswerId) return 'correct';
  if (answerId === selected) return 'wrong';
  return 'dimmed';
}

export function mergeGlossary(first: readonly GlossaryEntry[], second: readonly GlossaryEntry[]): GlossaryEntry[] {
  const seen = new Set(first.map((entry) => entry.term.toLowerCase()));
  return [...first, ...second.filter((entry) => !seen.has(entry.term.toLowerCase()))];
}

/** Rend visible la répétition espacée : l'apprenant sait quand la question reviendra, et que c'est normal. */
function reviewMessage(result: CheckResult): string {
  if (!result.correct) return 'Cette question reviendra bientôt. C’est normal : on retient mieux ce qu’on revoit.';
  const days = Math.max(1, Math.round((new Date(result.nextReviewAt).getTime() - Date.now()) / DAY_MS));
  return days === 1 ? 'Vous la reverrez demain pour bien la retenir.' : `Vous la reverrez dans ${days} jours pour bien la retenir.`;
}
