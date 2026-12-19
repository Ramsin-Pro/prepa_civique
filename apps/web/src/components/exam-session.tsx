'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RequestError, getJson, isAborted, send } from '@/lib/client';
import { CUSTOM_MODE_NOTICE } from '@/lib/exam-modes';
import { withRetry } from '@/lib/retry';
import type { AnswerId, ExamQuestion, ExamView } from '@/lib/types';
import { buttonClasses } from './button';
import { ExamResultView } from './exam-result';
import { useAccount } from './header-menu';
import { ClockIcon } from './icons';
import { OfflineBanner } from './offline-banner';
import { AnswerLetter, DraftTag, LETTERS, StatementText, TypeTag, optionClasses } from './question-ui';
import { RequestProblem, type Problem } from './request-problem';
import { ScenePlaceBanner, knownScenePlace } from './scene-place';
import { SpeakButton } from './speak-button';
import { forgetExamAnswers, useExamAnswers } from './use-exam-answers';

// Examen blanc (E10) puis son résultat (E11).
// Connexion instable : chaque réponse est gardée sur l'appareil jusqu'à ce que le serveur l'ait enregistrée, et part
// dès que possible. Le chronomètre suit la fin fixée par le serveur (il continue pendant une coupure, comme le jour de
// l'examen). « Terminer » envoie d'abord les réponses en attente, puis demande la correction, avec nouveaux essais.

// L'identifiant vient de l'adresse de la page : seul un UUID est accepté, pour qu'une adresse fabriquée
// (/examen-blanc/../…) ne fasse jamais appeler une autre adresse de l'API par le navigateur.
const EXAM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND = 'Examen blanc introuvable.';
/** Écart minimal entre l'horloge du téléphone et celle du serveur pour corriger le chronomètre (l'en-tête Date est à la seconde). */
const MIN_CLOCK_SKEW_MS = 3_000;

/** Adresse de l'API pour un examen blanc : identifiant vérifié, puis encodé. */
const examUrl = (id: string, suffix = '') => `/api/exams/${encodeURIComponent(id)}${suffix}`;

/** Écart entre l'heure du serveur (en-tête Date de la réponse) et celle de l'appareil, souvent fausse sur un téléphone. */
function clockSkew(headers: Headers): number {
  const serverNow = Date.parse(headers.get('date') ?? '');
  if (!Number.isFinite(serverNow)) return 0;
  // L'en-tête est arrondi à la seconde inférieure : on compte une demi-seconde.
  const skew = serverNow + 500 - Date.now();
  return Math.abs(skew) >= MIN_CLOCK_SKEW_MS ? skew : 0;
}

/** Examen blanc (E10) puis son résultat (E11). */
export function ExamSession({ id }: { id: string }) {
  const validId = EXAM_ID.test(id);
  const [exam, setExam] = useState<ExamView | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [skew, setSkew] = useState(0);
  const [lostAnswers, setLostAnswers] = useState(0);
  // Examen introuvable sans compte connecté : souvent une session expirée, on propose de se reconnecter.
  const me = useAccount();

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    setProblem(null);
    withRetry(
      (signal) =>
        getJson<ExamView>(examUrl(id), {
          signal,
          onHeaders: (headers) => setSkew(clockSkew(headers)),
        }),
      {
        signal: controller.signal,
        onRetry: ({ offline }) => setProblem({ kind: 'waiting', offline }),
      },
    )
      .then((data) => {
        setProblem(null);
        setExam(data);
      })
      .catch((error: unknown) => {
        if (!isAborted(error)) setProblem({ kind: 'error', error });
      });
    return () => controller.abort();
  }, [id, validId, attempt]);

  const onFinished = useCallback((finished: ExamView, lost: number) => {
    forgetExamAnswers(finished.id);
    setLostAnswers(lost);
    setExam(finished);
  }, []);

  if (!validId || problem?.kind === 'error') {
    const error = validId && problem?.kind === 'error' ? problem.error : new RequestError(404, 'not_found', NOT_FOUND);
    const retryable = error instanceof RequestError && error.retryable;
    return (
      <div className="grid gap-4 rounded-carte border border-ligne bg-white p-6 shadow-carte">
        <RequestProblem problem={{ kind: 'error', error }} waitingText="" onRetry={retryable ? () => setAttempt((n) => n + 1) : undefined} />
        {retryable && <p className="text-petit text-encre-doux">Vos réponses déjà enregistrées sont gardées, et le chronomètre continue.</p>}
        {/* Un examen introuvable vient souvent d'une session expirée : l'examen est rattaché au compte. */}
        {validId && me === null && error instanceof RequestError && error.status === 404 && (
          <p className="text-petit">
            Vous aviez commencé cet examen avec votre compte ?{' '}
            <Link
              href={`/connexion?suite=${encodeURIComponent(`/examen-blanc/${id}`)}`}
              className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4"
            >
              Reconnectez-vous
            </Link>
          </p>
        )}
        <Link href="/examen-blanc" className={buttonClasses('secondary', 'justify-self-start')}>
          Retour à l’examen blanc
        </Link>
      </div>
    );
  }
  if (!exam) {
    return (
      <div className="grid gap-2">
        {problem && (
          <RequestProblem
            problem={problem}
            waitingText="L’examen s’affichera dès que possible. Le chronomètre continue pendant la coupure."
            onRetry={() => setAttempt((n) => n + 1)}
          />
        )}
        <p aria-live="polite" className="rounded-carte border border-ligne bg-white p-6 text-encre-doux shadow-carte">
          Chargement de l’examen…
        </p>
      </div>
    );
  }
  // Examen personnalisé « texte plus grand » : l'épreuve et son résultat, pour lire la correction dans les mêmes conditions.
  return (
    <div style={exam.options.largeText ? LARGE_TEXT : undefined}>
      {exam.result ? (
        <ExamResultView exam={exam} lostAnswers={lostAnswers} />
      ) : (
        <ExamRunner key={exam.id} exam={exam} skew={skew} onFinished={onFinished} />
      )}
    </div>
  );
}

/**
 * Texte plus grand (examen personnalisé) : les tailles de la charte, redéfinies pour ce bloc, environ un quart plus
 * grandes. Les classes text-petit, text-courant et text-enonce lisent ces variables : tout suit, cibles comprises.
 */
const LARGE_TEXT = {
  '--text-petit': '1.1875rem',
  '--text-courant': '1.375rem',
  '--text-enonce': '1.625rem',
  fontSize: '1.375rem',
} as CSSProperties;

/** Lieu de la scène (R10) : seulement pour une mise en situation, et seulement s'il est connu du site. */
const placeOf = (question: ExamQuestion) => (question.type === 'ORIGINAL_SITUATION' ? knownScenePlace(question.scenePlace) : null);

/**
 * Secondes restantes, recalculées chaque seconde à partir de la fin fixée par le serveur (corrigée de l'écart d'horloge) :
 * pas de dérive, et le compte est juste au retour sur l'onglet, même si le navigateur a ralenti la minuterie en arrière-plan.
 */
function useRemainingSeconds(expiresAt: string, skew: number): number {
  const end = useMemo(() => new Date(expiresAt).getTime(), [expiresAt]);
  const compute = useCallback(() => Math.max(0, Math.ceil((end - (Date.now() + skew)) / 1000)), [end, skew]);
  const [remaining, setRemaining] = useState(compute);
  useEffect(() => {
    const update = () => setRemaining(compute());
    update();
    const timer = setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [compute]);
  return remaining;
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

function ExamRunner({ exam, skew, onFinished }: { exam: ExamView; skew: number; onFinished: (exam: ExamView, lostAnswers: number) => void }) {
  // Le temps écoulé pendant l'envoi d'une réponse (409) termine l'examen : `finish` est défini plus bas.
  const finishRef = useRef<() => Promise<void>>(async () => undefined);
  const { answers, unsaved, problem: answerProblem, choose, retry, flush } = useExamAnswers(exam, () => void finishRef.current());
  // Reprise : la première question sans réponse, en comptant celles gardées sur l'appareil pendant une coupure.
  const [index, setIndex] = useState(() => Math.max(0, exam.questions.findIndex((question) => answers[question.id] == null)));
  const [announcement, setAnnouncement] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [finishProblem, setFinishProblem] = useState<Problem | null>(null);
  const [showGrid, setShowGrid] = useState(false);
  // Questions marquées « pour y revenir » : simple repère pendant l'épreuve, gardé dans la page, sans appel à l'API.
  const [marked, setMarked] = useState<ReadonlySet<number>>(() => new Set());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const statementRef = useRef<HTMLHeadingElement>(null);
  const finishStarted = useRef(false);
  const finishController = useRef<AbortController | null>(null);
  const announced = useRef({ ten: false, five: false, one: false });
  const remaining = useRemainingSeconds(exam.expiresAt, skew);
  // Sans limite de temps (examen personnalisé) : pas de chronomètre affiché. La fin fixée par le serveur, des jours plus
  // tard, termine quand même l'examen s'il est rouvert après.
  const timed = exam.durationSeconds !== null;
  const custom = exam.mode === 'custom';
  const timeOver = remaining <= 0;

  /**
   * Fin de l'examen : d'abord les réponses en attente, puis la correction. Un seul envoi à la fois (double toucher sur
   * « Terminer », fin du temps au même moment). Hors ligne, l'envoi attend la connexion ; après un échec, « Réessayer ».
   */
  const finish = useCallback(async () => {
    if (finishStarted.current) return;
    finishStarted.current = true;
    const controller = new AbortController();
    finishController.current = controller;
    setFinishing(true);
    setFinishProblem(null);
    try {
      const { lost } = await flush(controller.signal);
      const view = await withRetry(
        (signal) =>
          send<ExamView>('POST', examUrl(exam.id, '/finish'), undefined, {
            signal,
          }),
        {
          signal: controller.signal,
          onRetry: ({ offline }) => setFinishProblem({ kind: 'waiting', offline }),
        },
      );
      onFinished(view, lost);
    } catch (error) {
      if (isAborted(error)) return;
      finishStarted.current = false;
      setFinishing(false);
      setFinishProblem({ kind: 'error', error });
    } finally {
      if (finishController.current === controller) finishController.current = null;
    }
  }, [exam.id, flush, onFinished]);
  finishRef.current = finish;

  // Page quittée pendant la fin : les essais s'arrêtent (le serveur termine de toute façon l'examen à l'expiration).
  useEffect(() => () => finishController.current?.abort(), []);

  // Fin automatique à l'expiration du temps (E10).
  useEffect(() => {
    if (timeOver) void finish();
  }, [timeOver, finish]);

  // Annonces pour les lecteurs d'écran, sans annoncer chaque seconde.
  useEffect(() => {
    if (!timed) return;
    if (remaining <= 600 && remaining > 300 && !announced.current.ten) {
      announced.current.ten = true;
      setAnnouncement('Il reste 10 minutes.');
    } else if (remaining <= 300 && remaining > 60 && !announced.current.five) {
      announced.current.five = true;
      setAnnouncement('Il reste 5 minutes.');
    } else if (remaining <= 60 && remaining > 0 && !announced.current.one) {
      announced.current.one = true;
      setAnnouncement('Il reste 1 minute.');
    }
  }, [remaining, timed]);

  // Avertissement avant de quitter la page pendant l'examen (E10).
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    statementRef.current?.focus();
  }, [index]);

  function toggleMark(questionId: number) {
    setMarked((current) => {
      const next = new Set(current);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  }

  const total = exam.questions.length;
  const answeredCount = exam.questions.filter((question) => answers[question.id] != null).length;
  const question = exam.questions[index]!;
  // Sous 5 minutes, le minuteur passe sur fond ocre : un signal visible, sans le rouge qui inquiète (R6).
  const urgent = timed && remaining <= 300;
  const isMarked = marked.has(question.id);
  const place = placeOf(question);
  // Lecture à voix haute (examen personnalisé) : l'énoncé et les réponses dans l'ordre affiché, désignées par leurs
  // identifiants opaques ; la voix du navigateur lit le même texte si la voix du serveur n'est pas disponible.
  const spokenQuestion = `${question.statement} ${question.answers.map((answer, position) => `Réponse ${LETTERS[position]} : ${answer.text}.`).join(' ')}`;
  const questionAudio = `/api/speech/question/${question.id}?${new URLSearchParams({ order: question.answers.map((answer) => answer.id).join(',') })}`;
  const unsavedText = `${unsaved} réponse${unsaved > 1 ? 's' : ''} pas encore enregistrée${unsaved > 1 ? 's' : ''}`;

  return (
    <div className="grid gap-4">
      <div className="sticky top-0 z-10 -mx-4 border-b border-ligne bg-papier/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {timed ? (
            <span
              className={`inline-flex min-h-10 items-center gap-2 rounded-full font-bold tabular-nums text-encre ${
                urgent ? 'border-2 border-ocre-500 bg-ocre-100 px-2.5' : ''
              }`}
            >
              <ClockIcon className="size-5" />
              <span className="sr-only">Temps restant :</span>
              {clock(remaining)}
            </span>
          ) : (
            <span className="inline-flex min-h-10 items-center gap-2 font-bold text-encre">
              <ClockIcon className="size-5" />
              Sans limite de temps
            </span>
          )}
          <span className="text-petit text-encre-doux">
            <strong className="text-encre tabular-nums">{answeredCount}</strong> / {total} répondues
          </span>
          <button
            type="button"
            onClick={() => dialogRef.current?.showModal()}
            disabled={finishing}
            aria-label="Terminer l’examen"
            className="inline-flex min-h-12 items-center justify-center rounded-bouton border-2 border-encre px-3 text-petit font-bold text-encre transition-colors hover:bg-encre hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
          >
            <span className="sm:hidden">Terminer</span>
            <span className="max-sm:hidden">Terminer l’examen</span>
          </button>
        </div>
        <div aria-hidden="true" className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ligne">
          <div className="h-full rounded-full bg-sapin-500 transition-[width]" style={{ width: `${(answeredCount / total) * 100}%` }} />
        </div>
        {urgent && !timeOver && <p className="mt-2 text-petit font-bold">Il reste moins de 5 minutes.</p>}
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
        <OfflineBanner
          message={`Pas de connexion internet. Vos réponses sont gardées sur ce téléphone et seront envoyées dès le retour de la connexion.${timed ? ' Le chronomètre continue.' : ''}`}
          className="mt-2"
        />
      </div>

      {/* Fin de l'examen en cours ou en difficulté : ce qui se passe, et quoi faire. */}
      {(finishing || finishProblem) && (
        <div className="grid gap-2">
          {finishing && !finishProblem && (
            <p role="status" className="rounded-xl border border-ligne bg-white px-4 py-3 font-bold">
              {timeOver && timed ? 'Le temps est écoulé. Correction de l’examen…' : 'Correction de l’examen…'}
            </p>
          )}
          {finishProblem && (
            <RequestProblem
              problem={finishProblem}
              waitingText="Vos réponses sont gardées. L’examen sera corrigé dès que possible."
              onRetry={() => {
                finishController.current?.abort();
                finishStarted.current = false;
                void finish();
              }}
              retryLabel="Réessayer de terminer"
            />
          )}
        </div>
      )}

      <div className="rounded-carte border border-ligne bg-white shadow-carte">
        <div className="grid gap-4 px-5 pt-5 sm:gap-5 sm:py-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-petit text-encre-doux">
              Question <strong className="text-encre">{index + 1}</strong> sur {total}
            </span>
            <TypeTag type={question.type} />
            {question.inReview && <DraftTag />}
          </div>

          {/* Rappel permanent pendant un examen personnalisé (R17) : ce n'est pas l'examen tel qu'il se passe. */}
          {custom && <p className="rounded-r-lg border-l-4 border-ocre-500 bg-ocre-100 px-3 py-2 text-petit">{CUSTOM_MODE_NOTICE}</p>}

          {exam.options.readAloud && (
            <div>
              <SpeakButton key={question.id} text={spokenQuestion} src={questionAudio} label="Écouter la question" />
            </div>
          )}

          {/* Le lieu, juste au-dessus de « La situation », comme à l'entraînement. */}
          {place && <ScenePlaceBanner place={place} />}

          {/* Temps écoulé (avec la marge du serveur) : plus de réponse possible, la correction arrive. */}
          <fieldset className="min-w-0" disabled={finishing || timeOver}>
            <legend>
              <h1 ref={statementRef} tabIndex={-1} className="font-texte text-enonce font-bold tracking-normal">
                <StatementText statement={question.statement} type={question.type} />
              </h1>
            </legend>
            <div className="mt-5 grid gap-3">
              {question.answers.map((answer, position) => {
                const selected = answers[question.id] === answer.id;
                return (
                  <label key={answer.id} id={`proposition-${position + 1}`} className={optionClasses(selected ? 'selected' : 'idle')}>
                    <input
                      type="radio"
                      name={`question-${question.id}`}
                      value={answer.id}
                      checked={selected}
                      onChange={() => choose(question.id, answer.id)}
                      className="sr-only"
                    />
                    <AnswerLetter state={selected ? 'selected' : 'idle'} position={position} />
                    <span className="flex-1">{answer.text}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <button
            type="button"
            onClick={() => toggleMark(question.id)}
            aria-pressed={isMarked}
            className={`inline-flex min-h-12 items-center gap-2 justify-self-start rounded-bouton border-2 px-4 text-petit font-bold transition-colors ${
              isMarked ? 'border-ocre-500 bg-ocre-100 text-encre' : 'border-ligne bg-white text-encre-doux hover:border-ocre-500'
            }`}
          >
            <FlagIcon filled={isMarked} />
            {isMarked ? 'Marquée pour y revenir' : 'Marquer pour y revenir'}
          </button>

          {/* Réponses pas encore enregistrées : elles restent choisies, et partent toutes seules. */}
          {answerProblem && (
            <RequestProblem
              problem={answerProblem}
              waitingText={`${unsavedText} : elle${unsaved > 1 ? 's partiront' : ' partira'} dès que possible.${
                finishing ? ' La correction suivra.' : ' Vous pouvez continuer l’examen.'
              }`}
              onRetry={retry}
            />
          )}

          {/* Sur téléphone, « Précédente » et « Suivante » restent collés en bas de l'écran. */}
          <div className="sticky bottom-0 z-10 -mx-5 flex flex-wrap justify-between gap-3 border-t border-ligne bg-white/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
            <button type="button" onClick={() => setIndex((current) => current - 1)} disabled={index === 0} className={buttonClasses('secondary')}>
              Précédente
            </button>
            {index < total - 1 ? (
              <button type="button" onClick={() => setIndex((current) => current + 1)} className={buttonClasses('primary')}>
                Suivante
              </button>
            ) : (
              <button type="button" onClick={() => dialogRef.current?.showModal()} disabled={finishing} className={buttonClasses('primary')}>
                Terminer l’examen
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-ligne bg-papier px-5 py-2">
          <button
            type="button"
            onClick={() => setShowGrid((open) => !open)}
            aria-expanded={showGrid}
            className="inline-flex min-h-12 items-center text-left text-petit font-bold text-encre-doux underline-offset-4 hover:text-sapin-700 hover:underline"
          >
            {`${showGrid ? 'Masquer la liste des questions' : 'Voir toutes les questions'}${
              marked.size > 0 ? ` (${marked.size} marquée${marked.size > 1 ? 's' : ''})` : ''
            }`}
          </button>
          {showGrid && (
            <QuestionGrid
              questions={exam.questions}
              answers={answers}
              marked={marked}
              current={index}
              onSelect={(target) => {
                setIndex(target);
                setShowGrid(false);
              }}
            />
          )}
        </div>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby="terminer-titre"
        className="m-auto w-[min(92vw,28rem)] rounded-carte border border-ligne bg-white p-6 text-encre shadow-carte backdrop:bg-encre/50"
      >
        <h2 id="terminer-titre" className="text-[1.375rem]">
          Terminer l’examen blanc ?
        </h2>
        <p className="mt-3">
          {answeredCount === total
            ? 'Vous avez répondu à toutes les questions.'
            : `Il reste ${total - answeredCount} question${total - answeredCount > 1 ? 's' : ''} sans réponse. Une question sans réponse compte comme une erreur.`}
        </p>
        {marked.size > 0 && (
          <p className="mt-2">
            Vous avez marqué {marked.size} question{marked.size > 1 ? 's' : ''} pour y revenir.
          </p>
        )}
        {unsaved > 0 && (
          <p className="mt-2">
            {unsaved > 1
              ? `Les ${unsaved} réponses pas encore enregistrées seront envoyées avant la correction.`
              : 'La réponse pas encore enregistrée sera envoyée avant la correction.'}
          </p>
        )}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button type="button" onClick={() => dialogRef.current?.close()} className={buttonClasses('secondary')}>
            Revenir aux questions
          </button>
          <button
            type="button"
            onClick={() => {
              dialogRef.current?.close();
              void finish();
            }}
            disabled={finishing}
            className={buttonClasses('primary')}
          >
            Terminer maintenant
          </button>
        </div>
      </dialog>
    </div>
  );
}

function QuestionGrid({
  questions,
  answers,
  marked,
  current,
  onSelect,
}: {
  questions: ExamQuestion[];
  answers: Record<number, AnswerId | null>;
  marked: ReadonlySet<number>;
  current: number;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="pb-3">
      {/* Légende : l'état se lit par la couleur et par un signe, jamais par la couleur seule. */}
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-petit text-encre-doux">
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-4 rounded border-2 border-sapin-500 bg-sapin-50" />
          Répondue
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-4 rounded border-2 border-ligne bg-white" />
          Sans réponse
        </li>
        <li className="flex items-center gap-1.5">
          <FlagIcon filled />
          Marquée pour y revenir
        </li>
      </ul>
      <ol className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-2">
        {questions.map((question, index) => {
          const answered = answers[question.id] != null;
          const flagged = marked.has(question.id);
          return (
            <li key={question.id}>
              <button
                type="button"
                onClick={() => onSelect(index)}
                aria-current={index === current ? 'step' : undefined}
                aria-label={`Question ${index + 1}, ${answered ? 'répondue' : 'sans réponse'}${flagged ? ', marquée pour y revenir' : ''}`}
                className={`relative grid h-12 w-full place-items-center rounded-lg border-2 text-courant font-bold tabular-nums ${
                  flagged
                    ? 'border-ocre-500 bg-ocre-100 text-encre'
                    : answered
                      ? 'border-sapin-500 bg-sapin-50 text-sapin-700'
                      : 'border-ligne bg-white text-encre-doux'
                } ${index === current ? 'ring-2 ring-encre ring-offset-2' : ''}`}
              >
                {index + 1}
                {flagged && <FlagIcon filled className="absolute right-0.5 top-0.5 size-3.5" />}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Petit drapeau du marquage « pour y revenir ». */
function FlagIcon({ filled = false, className = 'size-4' }: { filled?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`flex-none text-ocre-700 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 21V4" />
      <path d="M5 4h11l-2 4 2 4H5" fill={filled ? 'currentColor' : 'none'} />
    </svg>
  );
}
