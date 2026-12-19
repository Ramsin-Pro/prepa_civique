'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { RequestError, getJson, isAborted, send } from '@/lib/client';
import { SERVICE_UNAVAILABLE } from '@/lib/errors';
import { withRetry } from '@/lib/retry';
import { canResume, currentOwner, readSeries, writeSeries, type Answered } from '@/lib/saved-series';
import { trackSeries, type SeriesMode } from '@/lib/series-analytics';
import type { AnonymousTrial, AnswerId, CheckResult, PublicQuestion, TrainingAccess, TrainingMode } from '@/lib/types';
import { AccountWall } from './account-wall';
import { buttonClasses } from './button';
import { FavoriteButton } from './favorite-button';
import { OfflineBanner, useOnline } from './offline-banner';
import { OfferLink } from './premium/offer-link';
import {
  AnswerLetter,
  DraftTag,
  GlossaryDefinition,
  GlossaryList,
  GlossaryText,
  LETTERS,
  StatementText,
  TypeTag,
  glossaryTermsIn,
  optionClasses,
} from './question-ui';
import { Correction, mergeGlossary, optionState } from './quiz-correction';
import { EmptySeries, Panel, QUESTIONS_PER_SERIES, Summary, plural } from './quiz-summary';
import { ReportQuestion } from './report-question';
import { RequestProblem, type Problem } from './request-problem';
import { RouteProgress, type Outcome } from './route-progress';
import { ScenePlaceBanner, knownScenePlace } from './scene-place';
import { SpeakButton, SpeechRateChoice } from './speak-button';

// Série d'entraînement (E08) : une question à la fois, corrigée par le serveur, gardée sur l'appareil pour la reprendre.
// Connexion instable (public sur téléphone) : une réponse envoyée pendant une coupure n'est jamais perdue. Elle reste
// choisie et verrouillée, repart toute seule (au retour de la connexion, ou après quelques secondes), et la série
// ignore toute correction qui arrive pour une série ou une question qui n'est plus affichée.

/** Attente maximale de la vérification du compte avant de reprendre une série gardée (réseau lent). */
const OWNER_CHECK_MS = 5_000;

/**
 * Clé d'idempotence, la même pour tous les essais d'une même réponse. L'API ignore déjà une réponse identique renvoyée
 * dans les 60 s ; la clé couvre aussi un renvoi plus tardif (longue coupure) quand l'API la lira (voir le rapport).
 */
const newRequestKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

/** Refus définitif à la vérification (question réservée, retirée, prise dans un examen blanc en cours) : on peut la passer. */
const canSkipAfter = (error: unknown) => error instanceof RequestError && error.kind === 'http' && !error.retryable && error.status !== 401;

type Props = {
  pathSlug: string;
  mode: TrainingMode;
  topicSlug?: string;
  notion?: string;
  /** Filtres d'une série personnalisée (E07) */
  difficulty?: number;
  seen?: 'new' | 'seen';
  size?: number;
  /** Mode compté dans les statistiques internes : `sheet` pour le mini-quiz d'une fiche. Par défaut, `mode`. */
  analyticsMode?: SeriesMode;
  /** « Les 5 questions du jour » (R7) : un bilan qui dit « c'est fait » et montre la semaine. */
  daily?: boolean;
  /** Questions précises à refaire (après la révision à l'écoute), avec les mêmes droits que d'habitude. */
  ids?: readonly number[];
  /** « Mises en situation » (R10) : seulement les mises en situation rédigées par l'équipe, avec les droits habituels. */
  questionType?: 'situation';
};

export function Quiz({
  pathSlug,
  mode,
  topicSlug,
  notion,
  difficulty,
  seen,
  size = QUESTIONS_PER_SERIES,
  analyticsMode,
  daily = false,
  ids,
  questionType,
}: Props) {
  const [series, setSeries] = useState(0); // incrémenté pour recommencer une série
  const [reload, setReload] = useState(0); // incrémenté pour redemander la même série après un échec de chargement
  const [questions, setQuestions] = useState<PublicQuestion[] | null>(null);
  const [access, setAccess] = useState<TrainingAccess | null>(null);
  const [loadProblem, setLoadProblem] = useState<Problem | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<AnswerId | null>(null);
  const [result, setResult] = useState<CheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkProblem, setCheckProblem] = useState<Problem | null>(null);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  // Questions déjà corrigées de la série, pour revenir en arrière (E08 « précédent ») sans rejouer la réponse.
  const [answered, setAnswered] = useState<Answered>({});
  const [viewing, setViewing] = useState<number | null>(null);
  // Question du bilan rouverte en dernier : le focus y revient au retour sur le bilan.
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const [resumed, setResumed] = useState(false);
  // Mot du lexique ouvert dans l'énoncé, pour la question affichée seulement.
  const [statementTerm, setStatementTerm] = useState<{
    at: number;
    term: string;
  } | null>(null);
  // Essai sans compte refusé à la validation (série ouverte dans un autre onglet) : l'invitation remplace la série.
  const [wallAfterCheck, setWallAfterCheck] = useState(false);
  const online = useOnline();
  const idList = ids && ids.length > 0 ? ids.join(',') : '';
  // Le type n'est ajouté qu'aux séries filtrées : les séries déjà gardées des autres modes restent reprises.
  const storageKey = `repere:serie:${pathSlug}:${mode}:${topicSlug ?? ''}:${notion ?? ''}:${difficulty ?? ''}:${seen ?? ''}:${size}:${idList}${questionType ? `:${questionType}` : ''}`;

  const cardRef = useRef<HTMLDivElement>(null);
  const statementRef = useRef<HTMLHeadingElement>(null);
  const bannerRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  // Mesures (section 9 de l'audit UX) : un seul envoi de chaque événement par série.
  const runMode = useRef<SeriesMode>(analyticsMode ?? mode);
  const tracked = useRef({ start: false, firstAnswer: false, finish: false });
  // Numéro de la série affichée : une correction qui arrive pour une série précédente (nouvelle série, « Revoir mes
  // questions ») est ignorée au lieu de s'inscrire dans la nouvelle.
  const run = useRef(0);
  // Envoi de réponse en cours : un seul à la fois, même avec deux touchers rapides sur « Valider ».
  const checkInFlight = useRef<AbortController | null>(null);
  const requestKey = useRef<{
    run: number;
    position: number;
    answerId: AnswerId;
    key: string;
  } | null>(null);
  // Compte qui a commencé la série (null tant qu'il n'est pas connu : la série n'est alors pas gardée).
  const owner = useRef<string | null>(null);
  const definitionId = useId();

  function resetRun() {
    run.current += 1;
    checkInFlight.current?.abort();
    checkInFlight.current = null;
    setIndex(0);
    setSelected(null);
    setResult(null);
    setChecking(false);
    setCheckProblem(null);
    setOutcomes([]);
    setAnswered({});
    setViewing(null);
    setReturnTo(null);
    setResumed(false);
    setStatementTerm(null);
    setWallAfterCheck(false);
  }

  // Compte propriétaire des séries gardées : demandé une fois, et redemandé au retour de la connexion s'il a manqué.
  useEffect(() => {
    const controller = new AbortController();
    void withRetry(
      async (signal) => {
        const found = await currentOwner(signal);
        if (found === null) throw new RequestError(0, null, '', {}, 'network');
        return found;
      },
      { signal: controller.signal, attempts: 3 },
    )
      .then((found) => {
        owner.current = found;
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setQuestions(null);
    setLoadProblem(null);
    resetRun();
    runMode.current = analyticsMode ?? mode;
    tracked.current = { start: false, firstAnswer: false, finish: false };

    // Première ouverture : on reprend la série interrompue s'il y en a une. « Nouvelle série » repart de zéro.
    const saved = series === 0 && reload === 0 ? readSeries(storageKey) : null;
    if (series > 0) writeSeries(storageKey, null);

    void (async () => {
      if (saved) {
        // Série d'un autre compte sur cet appareil : oubliée. Serveur injoignable : elle est reprise quand même.
        const found = await Promise.race([currentOwner(signal), new Promise<null>((resolve) => setTimeout(() => resolve(null), OWNER_CHECK_MS))]);
        if (signal.aborted) return;
        if (found === null || canResume(saved, found)) {
          const current = saved.answered[saved.index];
          owner.current = found ?? owner.current ?? saved.owner;
          setQuestions(saved.questions);
          setAccess(saved.access);
          setIndex(saved.index);
          setAnswered(saved.answered);
          setOutcomes(saved.outcomes);
          setSelected(current?.selected ?? saved.pending);
          setResult(current?.result ?? null);
          setResumed(true);
          // Série reprise : son début a déjà été compté, sa première réponse aussi si elle existe.
          tracked.current = {
            start: true,
            firstAnswer: Object.keys(saved.answered).length > 0,
            finish: false,
          };
          return;
        }
        writeSeries(storageKey, null);
      }

      const query = new URLSearchParams({
        path: pathSlug,
        mode,
        limit: String(size),
      });
      if (idList) query.set('ids', idList);
      if (topicSlug) query.set('topic', topicSlug);
      if (notion) query.set('notion', notion);
      if (difficulty) query.set('difficulty', String(difficulty));
      if (seen) query.set('seen', seen);
      if (questionType) query.set('type', questionType);
      try {
        const data = await withRetry(
          (retrySignal) =>
            getJson<{ questions: PublicQuestion[]; access: TrainingAccess }>(`/api/training/questions?${query}`, { signal: retrySignal }),
          {
            signal,
            onRetry: ({ offline }) => setLoadProblem({ kind: 'waiting', offline }),
          },
        );
        if (!Array.isArray(data?.questions)) throw new RequestError(200, 'invalid_response', SERVICE_UNAVAILABLE, {}, 'invalid');
        setLoadProblem(null);
        setQuestions(data.questions);
        setAccess(data.access ?? null);
      } catch (error) {
        if (!isAborted(error) && !signal.aborted) setLoadProblem({ kind: 'error', error });
      }
    })();

    return () => controller.abort();
  }, [pathSlug, mode, topicSlug, notion, difficulty, seen, size, idList, questionType, series, reload, storageKey, analyticsMode]);

  // Composant quitté pendant un envoi : l'envoi et ses nouveaux essais s'arrêtent.
  useEffect(() => () => checkInFlight.current?.abort(), []);

  // La série est gardée après chaque réponse (avec la réponse choisie, pas encore corrigée), puis oubliée une fois terminée.
  useEffect(() => {
    if (!questions || questions.length === 0) return;
    if (index >= questions.length) writeSeries(storageKey, null);
    else if (owner.current !== null) {
      const pending = answered[index] ? null : selected;
      writeSeries(storageKey, {
        owner: owner.current,
        savedAt: Date.now(),
        questions,
        access,
        index,
        answered,
        outcomes,
        pending,
      });
    }
  }, [storageKey, questions, access, index, answered, outcomes, selected]);

  // Série commencée : la première question est affichée.
  useEffect(() => {
    if (!questions || questions.length === 0 || tracked.current.start) return;
    tracked.current.start = true;
    trackSeries('start', runMode.current, pathSlug);
  }, [questions, pathSlug]);

  // Série terminée : le bilan est affiché.
  const finished = questions !== null && questions.length > 0 && index >= questions.length;
  useEffect(() => {
    if (!finished || tracked.current.finish) return;
    tracked.current.finish = true;
    trackSeries('finish', runMode.current, pathSlug);
  }, [finished, pathSlug]);

  // Après la validation, les réponses restent à l'écran : on fait seulement défiler assez pour voir le verdict,
  // et le focus reste sur le bouton (« Question suivante ») plutôt que de sauter dans la correction.
  useEffect(() => {
    if (!result) return;
    const active = document.activeElement;
    if (!active || active === document.body || (active instanceof HTMLInputElement && active.disabled)) {
      submitRef.current?.focus({ preventScroll: true });
    }
    const banner = bannerRef.current;
    if (!banner) return;
    const visibleBottom = (barRef.current?.getBoundingClientRect().top ?? window.innerHeight) - 8;
    const rect = banner.getBoundingClientRect();
    const delta = Math.min(rect.bottom - visibleBottom, rect.top - 16);
    // Un petit déplacement direct : les réponses restent visibles au-dessus du verdict.
    if (delta > 0) window.scrollBy({ top: delta, behavior: 'instant' });
  }, [result]);

  // Pendant l'envoi, les réponses sont désactivées et le focus du clavier tombait sur la page : quand l'envoi échoue,
  // il revient sur le bouton principal, pour réessayer sans chercher où l'on était.
  useEffect(() => {
    if (checkProblem?.kind !== 'error') return;
    const active = document.activeElement;
    if (!active || active === document.body || (active instanceof HTMLInputElement && active.disabled)) {
      submitRef.current?.focus({ preventScroll: true });
    }
  }, [checkProblem]);

  useEffect(() => {
    if (index === 0 && viewing === null) return;
    // La carte revient en haut de l'écran (progression et étiquettes visibles), puis le focus va sur l'énoncé.
    cardRef.current?.scrollIntoView({ block: 'start' });
    statementRef.current?.focus({ preventScroll: true });
  }, [index, viewing]);

  if (loadProblem?.kind === 'error') {
    return (
      <Panel>
        <RequestProblem problem={loadProblem} waitingText="" onRetry={() => setReload((n) => n + 1)} />
      </Panel>
    );
  }

  if (!questions) {
    return (
      <>
        {loadProblem && (
          <RequestProblem
            problem={loadProblem}
            waitingText="Les questions se chargeront dès que possible."
            onRetry={() => setReload((n) => n + 1)}
            className="mb-2"
          />
        )}
        <QuestionSkeleton />
      </>
    );
  }

  // Essai sans compte terminé : aucune nouvelle série, l'invitation à créer un compte gratuit à la place.
  if ((questions.length === 0 && access?.accountRequired) || wallAfterCheck) {
    return (
      <AccountWall
        reason="trial"
        trialQuestions={access?.trial?.questions ?? QUESTIONS_PER_SERIES}
        freeQuestionsPerTopic={access?.freeQuestionsPerTopic ?? QUESTIONS_PER_SERIES}
        freeExams={access?.freeExams ?? 1}
        focus={wallAfterCheck}
      />
    );
  }

  if (questions.length === 0) return <EmptySeries mode={mode} locked={access?.locked ?? 0} situations={questionType === 'situation'} />;

  /** Revoir tout de suite les questions manquées de la série, dans un ordre et avec des propositions mélangés. */
  function replay(missed: PublicQuestion[]) {
    resetRun();
    runMode.current = 'errors';
    tracked.current = { start: false, firstAnswer: false, finish: false };
    setQuestions(
      shuffled(missed).map((question) => ({
        ...question,
        answers: shuffled(question.answers),
      })),
    );
    window.scrollTo({ top: 0 });
  }

  if (finished && viewing === null) {
    return (
      <>
        <OfflineBanner
          message="Pas de connexion internet. Vos réponses sont enregistrées. Attendez le retour de la connexion pour continuer."
          className="mb-2"
        />
        <Summary
          mode={mode}
          sheetQuiz={(analyticsMode ?? mode) === 'sheet'}
          daily={daily}
          pathSlug={pathSlug}
          topicSlug={topicSlug}
          size={size}
          custom={Boolean(idList)}
          questions={questions}
          answered={answered}
          access={access}
          focusItem={returnTo}
          onRestart={() => setSeries((n) => n + 1)}
          onReplay={replay}
          onView={(position) => {
            setReturnTo(position);
            setViewing(position);
          }}
        />
      </>
    );
  }

  // La question affichée : celle en cours, ou une question déjà corrigée revue en arrière.
  const shown = viewing ?? index;
  const reviewing = viewing !== null;
  const question = questions[shown]!;
  const isLast = index === questions.length - 1;
  const shownSelected = reviewing ? (answered[shown]?.selected ?? null) : selected;
  const shownResult = reviewing ? (answered[shown]?.result ?? null) : result;

  /**
   * Envoi de la réponse choisie. Échec passager : nouveaux essais automatiques (au retour de la connexion si l'appareil
   * est hors ligne) ; la réponse reste choisie et verrouillée. La correction n'est appliquée que si la série et
   * l'envoi sont toujours ceux affichés.
   */
  async function validate() {
    if (selected === null || checkInFlight.current || result) return;
    const myRun = run.current;
    const position = index;
    const answerId = selected;
    const questionId = question.id;
    const known = requestKey.current;
    if (!known || known.run !== myRun || known.position !== position || known.answerId !== answerId) {
      requestKey.current = {
        run: myRun,
        position,
        answerId,
        key: newRequestKey(),
      };
    }
    const key = requestKey.current!.key;
    const controller = new AbortController();
    checkInFlight.current = controller;
    setChecking(true);
    setCheckProblem(null);
    const stillHere = () => run.current === myRun && checkInFlight.current === controller;
    try {
      const checked = await withRetry(
        (signal) =>
          send<CheckResult>('POST', `/api/training/questions/${questionId}/check`, { answerId }, { signal, headers: { 'Idempotency-Key': key } }),
        {
          signal: controller.signal,
          onRetry: ({ offline }) => {
            if (stillHere()) setCheckProblem({ kind: 'waiting', offline });
          },
        },
      );
      if (!stillHere()) return;
      setCheckProblem(null);
      setResult(checked);
      // Questions d'essai restantes, données par le serveur après chaque réponse (null avec un compte).
      setAccess((previous) => (previous ? { ...previous, trial: checked.trial ?? null } : previous));
      setAnswered((previous) => ({
        ...previous,
        [position]: { selected: answerId, result: checked },
      }));
      setOutcomes((previous) => [...previous, checked.correct ? 'correct' : 'wrong']);
      if (!tracked.current.firstAnswer) {
        tracked.current.firstAnswer = true;
        trackSeries('first_answer', runMode.current, pathSlug);
      }
    } catch (error) {
      if (isAborted(error) || !stillHere()) return;
      if (error instanceof RequestError && error.code === 'account_required') {
        setWallAfterCheck(true);
        return;
      }
      setCheckProblem({ kind: 'error', error });
    } finally {
      if (checkInFlight.current === controller) {
        checkInFlight.current = null;
        if (run.current === myRun) setChecking(false);
      }
    }
  }

  /** « Réessayer maintenant » : l'attente en cours est abandonnée et la même réponse repart aussitôt. */
  function retryNow() {
    checkInFlight.current?.abort();
    checkInFlight.current = null;
    void validate();
  }

  function next() {
    setIndex((current) => current + 1);
    setSelected(null);
    setResult(null);
    setCheckProblem(null);
  }

  /** Question refusée pour de bon par le serveur : on passe à la suivante, sans correction ni réponse comptée. */
  function skip() {
    setOutcomes((previous) => [...previous, 'skipped']);
    next();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (reviewing) return;
    if (result) next();
    else void validate();
  }

  function toggleStatementTerm(term: string) {
    setStatementTerm((current) => (current?.at === shown && current.term === term ? null : { at: shown, term }));
  }

  const correctText = shownResult ? question.answers.find((answer) => answer.id === shownResult.correctAnswerId)?.text : undefined;
  const spokenQuestion = `${question.statement} ${question.answers.map((answer, position) => `Réponse ${LETTERS[position]} : ${answer.text}.`).join(' ')}`;
  // L'extrait audio lit les propositions dans l'ordre affiché, désignées par leurs identifiants opaques.
  const questionAudio = `/api/speech/question/${question.id}?${new URLSearchParams({ order: question.answers.map((answer) => answer.id).join(',') })}`;
  const glossary = mergeGlossary(question.glossary, shownResult?.glossary ?? []);
  const openStatementTerm = statementTerm?.at === shown ? statementTerm.term : null;
  // Lieu de la scène (R10) : seulement pour une mise en situation, et seulement s'il est connu du site.
  const place = question.type === 'ORIGINAL_SITUATION' ? knownScenePlace(question.scenePlace) : null;
  // Les mots expliqués là où ils apparaissent ; ceux des seules propositions restent dans une liste repliée.
  const underlined = glossaryTermsIn([question.statement, shownResult?.explanation ?? ''], glossary);
  const otherTerms = glossary.filter((entry) => !underlined.has(entry.term));
  const verdict = shownResult ? (shownResult.correct ? 'Bonne réponse.' : `Pas encore. La bonne réponse est : ${correctText ?? ''}.`) : '';
  const checkError = checkProblem?.kind === 'error' ? checkProblem.error : null;
  const submitLabel = result
    ? isLast
      ? 'Voir mon bilan'
      : 'Question suivante'
    : !checking
      ? 'Valider ma réponse'
      : online
        ? 'Vérification…'
        : 'En attente de la connexion…';
  const statementText = (text: string) => (
    <GlossaryText
      text={text}
      entries={glossary}
      openTerm={openStatementTerm}
      onToggle={toggleStatementTerm}
      definitionId={`${definitionId}-enonce`}
    />
  );

  return (
    <>
      {/* Hors ligne : une réponse choisie part dès le retour de la connexion (nouveaux essais automatiques). */}
      <OfflineBanner message="Pas de connexion internet. Vos réponses seront envoyées dès le retour de la connexion." className="mb-2" />
      {resumed && (
        <p role="status" className="mb-2 flex flex-wrap items-center justify-between gap-x-3 rounded-carte bg-sapin-50 pl-4 pr-1 text-petit">
          <span className="py-2">Vous reprenez votre série.</span>
          <button
            type="button"
            onClick={() => setSeries((n) => n + 1)}
            className="inline-flex min-h-11 items-center px-3 font-bold text-sapin-700 underline underline-offset-4"
          >
            Commencer une nouvelle série
          </button>
        </p>
      )}
      <div ref={cardRef} className="scroll-mt-2 overflow-clip rounded-carte border border-ligne bg-white shadow-carte">
        <div className="border-b border-ligne px-4 pb-2 pt-2 sm:px-5 sm:pb-3 sm:pt-3">
          <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-petit">
            <TypeTag type={question.type} />
            {/* Série mélangée : le thème est rappelé ici à partir de la tablette, et dans la correction sur téléphone. */}
            {mode !== 'topic' && (
              <span className="hidden rounded-md bg-papier px-2 py-0.5 font-bold text-encre-doux sm:inline">{question.topic.title}</span>
            )}
            {question.inReview && <DraftTag />}
            <span className="ml-auto whitespace-nowrap text-encre-doux">
              <span className="sr-only">Question </span>
              <strong className="text-encre tabular-nums">{shown + 1}</strong> sur {questions.length}
              {reviewing && ' · déjà corrigée'}
            </span>
          </div>
          <RouteProgress total={questions.length} current={finished ? questions.length : index} outcomes={outcomes} />
          {/* Dans l'en-tête de la carte : il revient à l'écran à chaque question. */}
          {access?.trial && <TrialLine trial={access.trial} />}
        </div>

        <form method="post" onSubmit={onSubmit} className="grid gap-2.5 px-4 pt-3 sm:gap-4 sm:px-5 sm:pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <SpeakButton text={spokenQuestion} src={questionAudio} label="Écouter" rate={false} />
            <FavoriteButton key={question.id} endpoint={`/api/favorites/${question.id}`} initial={question.favorite} wording="garder" />
          </div>

          {/* Le lieu, juste au-dessus de « La situation » ; l'étiquette « Mise en situation · rédigée par Repère » reste en tête. */}
          {place && <ScenePlaceBanner place={place} />}

          <fieldset disabled={shownResult !== null || checking || reviewing} className="min-w-0">
            {/* Les mots du lexique de l'énoncé s'ouvrent au toucher : la légende n'est pas désactivée avec le reste. */}
            <legend className="w-full">
              <h2 ref={statementRef} tabIndex={-1} className="font-texte text-enonce font-bold tracking-normal">
                {/* Mise en situation (R10) : la scène, puis la question, sans changer un mot de l'énoncé. */}
                <StatementText statement={question.statement} type={question.type} render={statementText} />
              </h2>
              <GlossaryDefinition
                id={`${definitionId}-enonce`}
                entry={glossary.find((entry) => entry.term === openStatementTerm) ?? null}
                onClose={() => setStatementTerm(null)}
                className="mt-2"
              />
            </legend>
            <div className="mt-2.5 grid gap-2 sm:mt-3.5 sm:gap-2.5">
              {question.answers.map((answer, position) => {
                const state = optionState(answer.id, shownSelected, shownResult);
                return (
                  <label key={answer.id} id={`proposition-${position + 1}`} className={optionClasses(state)}>
                    <input
                      type="radio"
                      name={`question-${question.id}`}
                      value={answer.id}
                      checked={shownSelected === answer.id}
                      onChange={() => setSelected(answer.id)}
                      className="peer sr-only"
                    />
                    <AnswerLetter state={state} position={position} />
                    <span className="flex-1">
                      {answer.text}
                      {state === 'correct' && <span className="sr-only"> (bonne réponse)</span>}
                      {state === 'wrong' && <span className="block text-petit font-bold text-brique-700">votre réponse</span>}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Le verdict est annoncé aux lecteurs d'écran sans déplacer le focus ni la page. */}
          <p role="status" className="sr-only">
            {verdict}
          </p>

          {shownResult && (
            <Correction
              key={`${question.id}-${shown}`}
              question={question}
              result={shownResult}
              correctText={correctText}
              glossary={glossary}
              bannerRef={bannerRef}
              showTopic={mode !== 'topic'}
            />
          )}

          <GlossaryList entries={otherTerms} title={underlined.size > 0 ? 'Autres mots expliqués' : 'Mots expliqués'} />

          {/* Hors ligne, le bandeau du haut et le bouton « En attente de la connexion… » le disent déjà : pas de doublon. */}
          {!reviewing && checkProblem && !(checkProblem.kind === 'waiting' && !online) && (
            <RequestProblem
              problem={checkProblem}
              waitingText="Votre réponse est gardée : elle sera envoyée dès que possible."
              onRetry={retryNow}
              actions={
                checkError !== null && canSkipAfter(checkError) ? (
                  <>
                    {checkError instanceof RequestError && checkError.code === 'premium_required' && (
                      <OfferLink place="quiz" className={buttonClasses('primary', 'text-petit')}>
                        Voir le pass Premium
                      </OfferLink>
                    )}
                    <button type="button" onClick={skip} className={buttonClasses('quiet', 'min-h-12 text-petit')}>
                      Passer cette question
                    </button>
                  </>
                ) : null
              }
            />
          )}

          {/* Le bouton principal reste collé en bas de l'écran, sur une seule ligne : pas besoin de faire défiler pour valider. */}
          <div
            ref={barRef}
            className="sticky bottom-[var(--barre-basse,0px)] z-10 -mx-4 flex items-center gap-2 border-t border-ligne bg-white/95 px-4 py-1.5 backdrop-blur sm:-mx-5 sm:px-5 sm:py-3"
          >
            {shown > 0 && (
              <button
                id="revoir-question-precedente"
                type="button"
                onClick={() => setViewing(shown - 1)}
                aria-label="Revoir la question précédente"
                title="Revoir la question précédente"
                className="grid size-12 flex-none place-items-center rounded-bouton border-2 border-ligne bg-white text-sapin-700 transition-colors hover:border-sapin-500"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5M11 6l-6 6 6 6" />
                </svg>
              </button>
            )}
            {reviewing ? (
              <button
                type="button"
                onClick={() => setViewing(finished ? null : viewing + 1 < index ? viewing + 1 : null)}
                className={buttonClasses('primary', 'flex-1')}
              >
                {finished ? 'Revenir au bilan' : viewing + 1 < index ? 'Question suivante' : 'Revenir à la question en cours'}
              </button>
            ) : (
              <button
                ref={submitRef}
                type="submit"
                disabled={!result && selected === null}
                aria-busy={checking}
                className={buttonClasses('primary', 'flex-1')}
              >
                {submitLabel}
              </button>
            )}
          </div>
        </form>

        <div className="border-t border-ligne bg-papier px-4 py-2 sm:px-5">
          <SpeechRateChoice />
        </div>
        <ReportQuestion key={question.id} questionId={question.id} />
      </div>
    </>
  );
}

/** Essai sans compte (visiteur) : une ligne discrète, les questions nouvelles encore possibles avant de créer un compte. */
function TrialLine({ trial }: { trial: AnonymousTrial }) {
  return (
    <p className="mt-1.5 text-petit text-encre-doux">
      {trial.remaining > 0
        ? `Essai sans compte : ${trial.remaining} ${plural(trial.remaining, 'question restante', 'questions restantes')}`
        : `Essai sans compte : vous avez fait vos ${trial.questions} questions`}
    </p>
  );
}

/** Pendant le chargement, la forme de la carte : un bloc pour l'énoncé, quatre pour les réponses. */
function QuestionSkeleton() {
  return (
    <div aria-busy="true" className="overflow-clip rounded-carte border border-ligne bg-white shadow-carte">
      <p role="status" className="sr-only">
        Chargement des questions…
      </p>
      <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
        <div className="border-b border-ligne px-4 pb-3 pt-3 sm:px-5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="h-6 w-36 rounded-md bg-ligne/70" />
            <span className="h-5 w-16 rounded-md bg-ligne/70" />
          </div>
          <span className="block h-4 rounded-full bg-ligne/50" />
        </div>
        <div className="grid gap-3.5 px-4 py-3.5 sm:px-5 sm:py-5">
          <div className="flex gap-2">
            <span className="h-12 w-28 rounded-full bg-ligne/60" />
            <span className="h-12 w-28 rounded-full bg-ligne/60" />
          </div>
          <div className="grid gap-2">
            <span className="h-6 w-full rounded-md bg-ligne/70" />
            <span className="h-6 w-2/3 rounded-md bg-ligne/70" />
          </div>
          <div className="grid gap-2.5">
            {[0, 1, 2, 3].map((position) => (
              <span key={position} className="h-14 rounded-xl border-2 border-ligne" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
