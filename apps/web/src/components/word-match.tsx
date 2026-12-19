'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { buttonClasses } from '@/components/button';

export type WordEntry = { term: string; definition: string };

/** Quatre mots par série : assez pour réfléchir, assez peu pour tenir sur un téléphone. */
export const WORDS_PER_ROUND = 4;

/** Durée pendant laquelle une définition qui ne convient pas reste marquée, avant de se défaire. */
const MISS_DELAY_MS = 900;

/** Tirage pseudo-aléatoire stable (même ordre au rendu serveur et dans le navigateur, sans saut à l'affichage). */
function seededShuffle<T>(items: readonly T[], seedText: string): T[] {
  let seed = 0;
  for (const char of seedText) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  const next = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(next() * (index + 1));
    const picked = result[other] as T;
    result[other] = result[index] as T;
    result[index] = picked;
  }
  return result;
}

/** Les mots d'une série : les suivants de la liste, complétés par les premiers s'il en reste moins de quatre. */
function roundWords(words: readonly WordEntry[], round: number): WordEntry[] {
  const fresh = words.slice(round * WORDS_PER_ROUND, (round + 1) * WORDS_PER_ROUND);
  const filler = words.filter((word) => !fresh.includes(word)).slice(0, WORDS_PER_ROUND - fresh.length);
  return [...fresh, ...filler];
}

type Selection = { side: 'term' | 'definition'; index: number } | null;

/**
 * « Les mots du thème » (audit du 21/11/2026, R15) : associer quatre mots à leur définition, en deux touchers.
 * Un exercice de vocabulaire rangé dans la fiche : ni score, ni temps, ni glisser-déposer. Une paire trouvée se colore
 * en vert sapin ; une erreur ne devient jamais rouge, la définition choisie se défait simplement.
 * Les mots viennent du vocabulaire de la fiche, puis du lexique : des textes déjà publics et relus.
 */
export function WordMatch({ words, seed }: { words: WordEntry[]; seed: string }) {
  const [round, setRound] = useState(0);
  const [selection, setSelection] = useState<Selection>(null);
  const [found, setFound] = useState<number[]>([]);
  const [miss, setMiss] = useState<Selection>(null);
  // Le texte d'aide reste sous le choix qui ne convenait pas jusqu'au toucher suivant : là où la personne regarde.
  const [note, setNote] = useState<Selection>(null);
  const [message, setMessage] = useState('');
  const missTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const rounds = Math.ceil(words.length / WORDS_PER_ROUND);
  const current = useMemo(() => roundWords(words, round), [words, round]);
  // Mots et définitions sont mélangés séparément : une définition n'est jamais en face de son mot.
  const items = useMemo(() => current.map((word, index) => ({ word, index })), [current]);
  const termItems = useMemo(() => seededShuffle(items, `${seed}-mots-${round}`), [items, seed, round]);
  const definitionItems = useMemo(() => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const order = seededShuffle(items, `${seed}-definitions-${round}-${attempt}`);
      if (order.every((item, position) => item.index !== termItems[position]?.index)) return order;
    }
    return [...termItems].reverse();
  }, [items, seed, round, termItems]);

  useEffect(() => () => {
    if (missTimer.current) clearTimeout(missTimer.current);
  }, []);

  const done = found.length === current.length;
  const hasMore = round + 1 < rounds;

  function choose(side: 'term' | 'definition', index: number, word: WordEntry) {
    if (found.includes(index)) return;
    if (missTimer.current) clearTimeout(missTimer.current);
    setMiss(null);
    setNote(null);
    // Deux fois le même côté : on change simplement de choix (ou on l'annule en touchant le même bouton).
    if (!selection || selection.side === side) {
      const same = selection?.side === side && selection.index === index;
      setSelection(same ? null : { side, index });
      if (!same) setMessage('');
      return;
    }
    if (selection.index === index) {
      setFound([...found, index]);
      setSelection(null);
      setMessage(`Paire trouvée : ${word.term}.`);
      return;
    }
    // Pas la bonne paire : rien ne devient rouge. Le dernier choix reste marqué un instant, puis se défait ;
    // le premier choix est gardé pour essayer une autre réponse.
    setMiss({ side, index });
    setNote({ side, index });
    setMessage(side === 'definition' ? 'Pas cette définition, essayez une autre.' : 'Pas ce mot, essayez un autre.');
    missTimer.current = setTimeout(() => setMiss(null), MISS_DELAY_MS);
  }

  function nextRound() {
    setRound(round + 1);
    setFound([]);
    setSelection(null);
    setMiss(null);
    setNote(null);
    setMessage('');
    headingRef.current?.focus();
  }

  const stateOf = (side: 'term' | 'definition', index: number) =>
    found.includes(index)
      ? 'found'
      : miss?.side === side && miss.index === index
        ? 'miss'
        : selection?.side === side && selection.index === index
          ? 'selected'
          : 'idle';

  const tone = {
    idle: 'border-ligne bg-white hover:border-sapin-500',
    selected: 'border-sapin-700 bg-sapin-50 shadow-[inset_0_0_0_2px_var(--color-sapin-700)]',
    miss: 'border-ocre-500 bg-ocre-100',
    found: 'border-sapin-700 bg-sapin-700 text-white',
  } as const;
  // Les identifiants `mot-N` et `definition-N` désignent la même paire : ils servent aux tests de bout en bout (Maestro),
  // l'ordre affiché, lui, est mélangé.
  const base =
    'flex min-h-12 w-full items-center gap-3 rounded-bouton border-2 px-3 py-2.5 text-left transition-colors duration-200 motion-reduce:transition-none disabled:cursor-default';

  return (
    <section aria-labelledby="mots-du-theme" className="rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-6">
      <h2 id="mots-du-theme" ref={headingRef} tabIndex={-1} className="text-[1.375rem] focus:outline-none">
        Les mots du thème
      </h2>
      <p className="mt-1 text-encre-doux">Touchez un mot, puis sa définition.</p>

      <div className="mt-5 grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] sm:gap-4">
        <div>
          <h3 className="sr-only">Les mots</h3>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-1">
            {termItems.map(({ word, index }) => {
              const state = stateOf('term', index);
              return (
                <li key={word.term}>
                  <button
                    type="button"
                    aria-pressed={state === 'selected'}
                    disabled={state === 'found'}
                    id={`mot-${index + 1}`}
                    onClick={() => choose('term', index, word)}
                    className={`${base} h-full font-bold ${tone[state]}`}
                  >
                    <span className="min-w-0 flex-1 first-letter:uppercase">{word.term}</span>
                    {state === 'found' && <CheckIcon />}
                  </button>
                  {note?.side === 'term' && note.index === index && <MissNote text={message} />}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <h3 className="sr-only">Les définitions</h3>
          <ul className="grid gap-2">
            {definitionItems.map(({ word, index }) => {
              const state = stateOf('definition', index);
              return (
                <li key={word.term}>
                  <button
                    type="button"
                    aria-pressed={state === 'selected'}
                    disabled={state === 'found'}
                    id={`definition-${index + 1}`}
                    onClick={() => choose('definition', index, word)}
                    className={`${base} ${tone[state]}`}
                  >
                    <span className="min-w-0 flex-1">
                      {/* Une fois la paire trouvée, le mot s'écrit au-dessus de sa définition : la couleur n'est pas le seul repère. */}
                      {state === 'found' && <span className="block font-bold first-letter:uppercase">{word.term}</span>}
                      {word.definition}
                    </span>
                    {state === 'found' && <CheckIcon />}
                  </button>
                  {note?.side === 'definition' && note.index === index && <MissNote text={message} />}
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Une seule zone annoncée : la paire trouvée, l'erreur douce, puis la fin de la série. Pendant l'exercice, elle
          sert aux lecteurs d'écran (l'aide visible est sous le bouton touché) ; à la fin, tout le monde la lit. */}
      <p role="status" className={done ? 'mt-5 font-bold text-sapin-700' : 'sr-only'}>
        {done ? `Les ${current.length} mots sont associés.` : message}
      </p>
      {done && hasMore && (
        <button type="button" onClick={nextRound} className={buttonClasses('secondary', 'mt-3')}>
          Encore 4 mots
        </button>
      )}
    </section>
  );
}

/** L'aide après un choix qui ne convient pas : en ocre, jamais en rouge. Déjà annoncée par la zone de statut. */
function MissNote({ text }: { text: string }) {
  return (
    <p aria-hidden="true" className="mt-1 text-petit font-bold text-ocre-700">
      {text}
    </p>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 12 12" className="size-5 flex-none" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 6.2l2.3 2.3L9.5 3.5" />
    </svg>
  );
}
