'use client';

import { useId, useState, type ReactNode } from 'react';
import { CUSTOM_MODE_LABEL, REAL_MODE_LABEL, durationLabel } from '@/lib/exam-modes';
import type { ExamMode, ExamTiming } from '@/lib/types';
import { StartExamButton } from './start-exam-button';

// Choix du mode avant l'examen blanc (décision n° 34, audit du 21/11/2026 R17). Deux grandes cartes, la première
// cochée par défaut : l'examen fidèle reste le repère. Les réglages n'apparaissent que pour l'examen personnalisé.
// Le bouton garde son libellé exact, « Commencer l'examen blanc » (Maestro le touche).

type Props = {
  pathSlug: string;
  questionCount: number;
  durationSeconds: number;
  extendedDurationSeconds: number;
  untimedDays: number;
  /** Examens blancs encore possibles avec le compte gratuit ; null en Premium. */
  freeLeft: number | null;
};

// Cible large et contour visible au clavier, comme les réponses des questions.
const cardBase =
  'flex cursor-pointer items-start gap-3 rounded-carte border-2 p-4 transition-colors has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ocre-500';
const cardTone = (checked: boolean) => (checked ? 'border-sapin-700 bg-sapin-50' : 'border-ligne bg-white hover:border-sapin-500');
const radio = 'mt-0.5 size-6 flex-none cursor-pointer accent-sapin-700';

export function ExamModeChoice({ pathSlug, questionCount, durationSeconds, extendedDurationSeconds, untimedDays, freeLeft }: Props) {
  const [mode, setMode] = useState<ExamMode>('real');
  // L'examen personnalisé sert à ceux qui ont besoin d'aide : le temps majoré est proposé d'emblée, et se change.
  const [timing, setTiming] = useState<ExamTiming>('extended');
  const [readAloud, setReadAloud] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const name = useId();

  const custom = mode === 'custom';
  const standard = durationLabel(durationSeconds);
  // Rien de changé : ce sont les conditions de l'examen, autant le dire.
  const sameAsExam = custom && timing === 'standard' && !readAloud && !largeText;

  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-3">
        <legend className="mb-3 text-[1.25rem] font-bold leading-snug">Comment voulez-vous passer l’examen blanc ?</legend>
        <label className={`${cardBase} ${cardTone(mode === 'real')}`}>
          <input type="radio" name={`${name}-mode`} value="real" checked={mode === 'real'} onChange={() => setMode('real')} className={radio} />
          <span className="grid gap-1">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-[1.1875rem] font-bold leading-snug">{REAL_MODE_LABEL}</span>
              <span className="rounded-full bg-sapin-700 px-2.5 py-0.5 text-petit font-bold text-white">Recommandé</span>
            </span>
            <span>
              {questionCount} questions en {standard}, sans aide.
            </span>
            <span className="text-encre-doux">C’est le mode le plus réaliste : il montre où vous en êtes vraiment.</span>
          </span>
        </label>
        <label className={`${cardBase} ${cardTone(custom)}`}>
          <input type="radio" name={`${name}-mode`} value="custom" checked={custom} onChange={() => setMode('custom')} className={radio} />
          <span className="grid gap-1">
            <span className="text-[1.1875rem] font-bold leading-snug">{CUSTOM_MODE_LABEL}</span>
            <span>Vous choisissez ce qui vous aide : plus de temps, la lecture à voix haute, un texte plus grand.</span>
          </span>
        </label>
      </fieldset>

      {freeLeft !== null && (
        <p className="text-petit text-encre-doux">
          Compte gratuit : {freeLeft} examen{freeLeft > 1 ? 's' : ''} blanc{freeLeft > 1 ? 's' : ''} disponible{freeLeft > 1 ? 's' : ''}.
          L’examen personnalisé compte aussi comme un examen blanc.
        </p>
      )}

      {custom && (
        <section aria-labelledby={`${name}-reglages`} className="grid gap-5 rounded-carte border border-ligne bg-white p-4 shadow-carte sm:p-5">
          <h2 id={`${name}-reglages`} className="text-[1.375rem] leading-tight">
            Vos réglages
          </h2>

          <Choice legend="Temps">
            {(
              [
                { value: 'standard', label: standard, detail: 'Comme à l’examen.' },
                {
                  value: 'extended',
                  label: durationLabel(extendedDurationSeconds),
                  detail: `${durationLabel(extendedDurationSeconds - durationSeconds)} de plus (un tiers du temps).`,
                },
                { value: 'untimed', label: 'Sans limite de temps', detail: 'Pas de chronomètre. Vous pouvez faire une pause.' },
              ] as const
            ).map((option) => (
              <label key={option.value} className={`${cardBase} min-h-14 p-3 ${cardTone(timing === option.value)}`}>
                <input
                  type="radio"
                  name={`${name}-temps`}
                  value={option.value}
                  checked={timing === option.value}
                  onChange={() => setTiming(option.value)}
                  className={radio}
                />
                <span className="grid">
                  <span className="font-bold">{option.label}</span>
                  <span className="text-petit text-encre-doux">{option.detail}</span>
                </span>
              </label>
            ))}
          </Choice>

          <YesNo
            legend="Lecture à voix haute des questions et des réponses"
            detail="Un bouton « Écouter » lit chaque question et ses réponses."
            name={`${name}-lecture`}
            value={readAloud}
            onChange={setReadAloud}
          />
          <YesNo
            legend="Texte plus grand"
            detail="Les questions et les réponses s’affichent en plus grand."
            name={`${name}-texte`}
            value={largeText}
            onChange={setLargeText}
          />

          <p className="rounded-r-lg border-l-4 border-ocre-500 bg-ocre-100 px-4 py-3 text-petit">
            Le résultat dira « {CUSTOM_MODE_LABEL} » : ce ne sont pas les conditions de l’examen.
          </p>
          <p className="text-petit text-encre-doux">
            Le jour de l’examen, certains candidats peuvent demander un aménagement (par exemple plus de temps). Renseignez-vous auprès de votre
            centre d’examen.
          </p>
        </section>
      )}

      {sameAsExam && (
        <p role="status" className="text-petit">
          Avec ces réglages, c’est comme le jour de l’examen. Pour un résultat comparé au seuil, choisissez plutôt « {REAL_MODE_LABEL} ».
        </p>
      )}

      <div className="grid gap-2">
        <StartExamButton
          pathSlug={pathSlug}
          mode={mode}
          options={custom ? { timing, readAloud, largeText } : undefined}
        />
        <p>
          {custom && timing === 'untimed'
            ? `Pas de chronomètre : prenez votre temps. Vous pouvez faire une pause et reprendre plus tard, pendant ${untimedDays} jours.`
            : 'Le chronomètre démarre quand vous touchez le bouton.'}
        </p>
      </div>
    </div>
  );
}

function Choice({ legend, detail, children }: { legend: string; detail?: string; children: ReactNode }) {
  const detailId = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={detail ? detailId : undefined}>
      <legend className="mb-1 font-bold">{legend}</legend>
      {detail && (
        <p id={detailId} className="-mt-1 mb-1 text-petit text-encre-doux">
          {detail}
        </p>
      )}
      {children}
    </fieldset>
  );
}

/** Oui ou non, en deux grands boutons côte à côte : plus clair qu'une case à cocher pour un public peu à l'aise à l'écrit. */
function YesNo({ legend, detail, name, value, onChange }: { legend: string; detail: string; name: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <Choice legend={legend} detail={detail}>
      <div className="grid grid-cols-2 gap-2">
        {[true, false].map((option) => (
          <label key={String(option)} className={`${cardBase} min-h-12 items-center justify-center p-2.5 ${cardTone(value === option)}`}>
            <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} className={`${radio} mt-0`} />
            <span className="font-bold">{option ? 'Oui' : 'Non'}</span>
          </label>
        ))}
      </div>
    </Choice>
  );
}
