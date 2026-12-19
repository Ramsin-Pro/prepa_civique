'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { errorMessage, getJson } from '@/lib/client';
import { withRetry } from '@/lib/retry';
import { trackSeries } from '@/lib/series-analytics';
import { browserVoices, pickBrowserVoice, speechStatus, speechStatusNow, useSpeechRate } from '@/lib/speech';
import type { AnswerSource, PublicQuestion, TrainingAccess } from '@/lib/types';
import { buttonClasses } from './button';
import { NavIcon } from './nav-icons';
import { OfflineBanner } from './offline-banner';
import { OfferLink } from './premium/offer-link';
import { AnswerLetter, DraftTag, LETTERS, SourceLine, TypeTag, type OptionState } from './question-ui';
import { ScenePlaceBanner, knownScenePlace } from './scene-place';
import { SpeechRateChoice } from './speak-button';

// Révision à l'écoute (R8 de l'audit UX) : le site lit la question et ses réponses, laisse 5 secondes pour
// réfléchir, puis lit la bonne réponse et son explication. Rien n'est enregistré dans la répétition espacée :
// la bonne réponse vient de GET /api/training/questions/:id/reveal, sa lecture de /api/speech/correction/:id?ecoute=1.
// La voix Rémy du serveur lit les extraits ; si elle manque (limite atteinte, réseau), la voix du navigateur prend
// le relais, comme pour les boutons « Écouter ».

const QUESTIONS_PER_SESSION = 10;
/** Questions demandées au serveur, pour écarter celles déjà écoutées pendant la visite. */
const FETCH_LIMIT = 40;
const THINK_MS = 5000;
/** Pause après l'explication, le temps de toucher « Je le savais » ou « Je ne le savais pas ». */
const AFTER_MS = 6000;

/** Bonne réponse révélée sans réponse de la personne (mêmes champs que la correction de l'entraînement). */
type Reveal = {
  correctAnswerId: string;
  explanation: string;
  answerSource: AnswerSource | null;
  verifiedAt: string | null;
};

type Step = 'question' | 'think' | 'answer' | 'after';
type Segment = {
  kind: 'question' | 'answer';
  src: string;
  text: string;
  marks: number[];
};
type Loaded = { questions: PublicQuestion[]; access: TrainingAccess | null };

/** Texte lu par la voix du navigateur, et position de chaque réponse dans ce texte (pour les allumer une à une). */
function questionSegment(question: PublicQuestion): Segment {
  let text = question.statement.trim();
  const marks: number[] = [];
  question.answers.forEach((answer, position) => {
    text += ' ';
    marks.push(text.length);
    text += `Réponse ${LETTERS[position]} : ${answer.text.trim()}.`;
  });
  const order = new URLSearchParams({
    order: question.answers.map((answer) => answer.id).join(','),
  });
  return {
    kind: 'question',
    src: `/api/speech/question/${question.id}?${order}`,
    text,
    marks,
  };
}

function answerSegment(question: PublicQuestion, reveal: Reveal): Segment {
  const correct = question.answers.find((answer) => answer.id === reveal.correctAnswerId)?.text;
  const text = `${correct ? `La bonne réponse est : ${correct.trim()}. ` : ''}${reveal.explanation}`;
  return {
    kind: 'answer',
    src: `/api/speech/correction/${question.id}?ecoute=1`,
    text,
    marks: [],
  };
}

/** Réponse en cours de lecture, d'après la position atteinte dans le texte. */
function answerAt(marks: readonly number[], position: number): number | null {
  let current: number | null = null;
  marks.forEach((mark, index) => {
    if (position >= mark) current = index;
  });
  return current;
}

const plural = (count: number, singular: string, several: string) => (count > 1 ? several : singular);

export function ListenSession({ pathSlug, topic }: { pathSlug: string; topic: { slug: string; title: string } | null }) {
  const rate = useSpeechRate();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [serverVoice, setServerVoice] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<'welcome' | 'playing' | 'end'>('welcome');
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>('question');
  const [paused, setPaused] = useState(false);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [thinkProgress, setThinkProgress] = useState(0);
  const [reveals, setReveals] = useState<Record<number, Reveal>>({});
  const [revealError, setRevealError] = useState<string | null>(null);
  const [knew, setKnew] = useState<Record<number, boolean>>({});
  const [heard, setHeard] = useState(0);
  const [fallback, setFallback] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  // Le moteur de lecture vit dans des références : ses rappels (fin d'extrait, minuteries) lisent l'état à jour.
  const questionsRef = useRef<PublicQuestion[]>([]);
  const indexRef = useRef(0);
  const stepRef = useRef<Step>('question');
  const pausedRef = useRef(false);
  const rateRef = useRef(rate);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Change à chaque lecture lancée ou arrêtée : un rappel d'une lecture précédente est ignoré. */
  const token = useRef(0);
  const segmentRef = useRef<Segment | null>(null);
  // « pending » : un extrait prêt, mis en attente parce que la personne a touché « Pause » pendant son chargement.
  const engine = useRef<'audio' | 'browser' | 'wait' | 'pending' | 'idle'>('idle');
  const spokenUpTo = useRef(0);
  const serverFailures = useRef(0);
  const useServer = useRef(false);
  const timer = useRef<{
    id: number | null;
    remaining: number;
    startedAt: number;
    total: number;
    then: () => void;
  } | null>(null);
  const revealPromises = useRef(new Map<number, Promise<Reveal>>());
  const heardIds = useRef(new Set<number>());
  const finishTracked = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);

  // Questions et voix préparées dès l'accueil : au toucher de « Commencer », la lecture part dans le geste
  // de la personne (sans geste, un navigateur refuse de lancer le son).
  useEffect(() => {
    let cancelled = false;
    // Chrome charge ses voix après la page : on les demande tout de suite, pour la voix de secours.
    if ('speechSynthesis' in window) void browserVoices();
    void speechStatus().then((status) => !cancelled && setServerVoice(status.available));
    void fetchQuestions().then((result) => {
      if (cancelled) return;
      if (typeof result === 'string') setLoadError(result);
      else setLoaded(result);
    });
    return () => {
      cancelled = true;
      stopAll();
    };
    // Chargement à l'ouverture, et à nouveau après « Réessayer » ; « Écouter 10 autres questions » recharge à la demande.
  }, [pathSlug, topic?.slug, loadAttempt]);

  /** Questions de la séance ; hors ligne, la demande attend le retour de la connexion. Un message lisible en cas d'échec. */
  async function fetchQuestions(): Promise<Loaded | string> {
    const query = new URLSearchParams({
      path: pathSlug,
      mode: topic ? 'topic' : 'mixed',
      limit: String(FETCH_LIMIT),
    });
    if (topic) query.set('topic', topic.slug);
    try {
      const data = await withRetry((signal) =>
        getJson<{ questions: PublicQuestion[]; access: TrainingAccess }>(`/api/training/questions?${query}`, { signal }),
      );
      const fresh = (Array.isArray(data?.questions) ? data.questions : [])
        .filter((question) => !heardIds.current.has(question.id))
        .slice(0, QUESTIONS_PER_SESSION);
      return { questions: fresh, access: data?.access ?? null };
    } catch (error) {
      return errorMessage(error);
    }
  }

  // Vitesse changée pendant l'écoute : l'extrait suit ; la voix du navigateur reprend au dernier mot lu.
  useEffect(() => {
    if (rateRef.current === rate) return;
    rateRef.current = rate;
    if (audioRef.current) audioRef.current.playbackRate = rate;
    if (engine.current === 'browser' && !pausedRef.current && segmentRef.current) speakWithBrowser(segmentRef.current, spokenUpTo.current);
  }, [rate]);

  // ─── Lecture ──────────────────────────────────────────────────────────────

  function clearTimer() {
    if (timer.current?.id != null) window.clearTimeout(timer.current.id);
    timer.current = null;
  }

  function stopAll() {
    token.current += 1;
    clearTimer();
    const audio = audioRef.current;
    if (audio) {
      audio.onended = audio.onerror = audio.ontimeupdate = null;
      audio.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    engine.current = 'idle';
  }

  /** Attente qui se met en pause avec le reste (silence de réflexion, pause après l'explication). */
  function wait(ms: number, then: () => void) {
    clearTimer();
    engine.current = 'wait';
    timer.current = {
      id: null,
      remaining: ms,
      startedAt: Date.now(),
      total: ms,
      then,
    };
    if (!pausedRef.current) startTimer();
  }

  function startTimer() {
    const current = timer.current;
    if (!current) return;
    current.startedAt = Date.now();
    current.id = window.setTimeout(() => {
      timer.current = null;
      engine.current = 'idle';
      current.then();
    }, current.remaining);
  }

  function play(segment: Segment) {
    stopAll();
    segmentRef.current = segment;
    spokenUpTo.current = 0;
    if (pausedRef.current) {
      engine.current = 'pending';
      return;
    }
    const audio = audioRef.current;
    if (useServer.current && audio) {
      const mine = ++token.current;
      engine.current = 'audio';
      let failed = false;
      const fail = () => {
        if (failed || token.current !== mine) return;
        failed = true;
        audio.onended = audio.onerror = audio.ontimeupdate = null;
        serverFailures.current += 1;
        // Deux échecs de suite (limite de lectures, réseau) : la voix du navigateur lit la suite de la séance.
        if (serverFailures.current >= 2) useServer.current = false;
        setFallback(true);
        speakWithBrowser(segment, 0);
      };
      audio.onended = () => {
        if (token.current !== mine) return;
        serverFailures.current = 0;
        segmentDone(segment);
      };
      audio.onerror = fail;
      audio.ontimeupdate = () => {
        if (token.current !== mine || segment.marks.length === 0 || !audio.duration) return;
        // Pas de repère de mot dans un extrait : la position est estimée d'après la part du texte déjà lue.
        setHighlight(answerAt(segment.marks, (audio.currentTime / audio.duration) * segment.text.length));
      };
      audio.src = segment.src;
      audio.playbackRate = rateRef.current;
      void audio.play().catch(fail);
      return;
    }
    speakWithBrowser(segment, 0);
  }

  function speakWithBrowser(segment: Segment, from: number) {
    token.current += 1;
    const mine = token.current;
    engine.current = 'browser';
    segmentRef.current = segment;
    if (!('speechSynthesis' in window)) {
      // Ni voix du serveur ni voix du navigateur : le texte reste à l'écran, le temps de le lire.
      wait(Math.max(4000, (segment.text.length - from) * 70), () => segmentDone(segment));
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(segment.text.slice(from));
    utterance.lang = 'fr-FR';
    utterance.rate = rateRef.current;
    spokenUpTo.current = from;
    utterance.onboundary = (event) => {
      if (token.current !== mine) return;
      spokenUpTo.current = from + event.charIndex;
      if (segment.marks.length > 0) setHighlight(answerAt(segment.marks, spokenUpTo.current));
    };
    const finished = () => {
      if (token.current === mine) segmentDone(segment);
    };
    utterance.onend = finished;
    utterance.onerror = finished;
    // Les voix ont été demandées à l'ouverture : la lecture part tout de suite, dans le geste de la personne.
    const voice = pickBrowserVoice(synth.getVoices());
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
  }

  function segmentDone(segment: Segment) {
    engine.current = 'idle';
    setHighlight(null);
    if (segment.kind === 'question') startThink();
    else startAfter();
  }

  // ─── Déroulé d'une question ───────────────────────────────────────────────

  function loadReveal(question: PublicQuestion): Promise<Reveal> {
    let promise = revealPromises.current.get(question.id);
    if (!promise) {
      // Un seul essai, avec un délai maximum : sans réponse, la séance passe à la question suivante au lieu de rester bloquée.
      promise = getJson<Reveal>(`/api/training/questions/${question.id}/reveal`);
      // Un échec n'est pas gardé : « Répéter » redemande la réponse.
      promise.catch(() => revealPromises.current.delete(question.id));
      revealPromises.current.set(question.id, promise);
    }
    return promise;
  }

  function setStepBoth(next: Step) {
    stepRef.current = next;
    setStep(next);
  }

  function startQuestion(position: number) {
    const question = questionsRef.current[position];
    if (!question) return finish();
    indexRef.current = position;
    setIndex(position);
    setStepBoth('question');
    setHighlight(null);
    setRevealError(null);
    setThinkProgress(0);
    if (!heardIds.current.has(question.id)) {
      heardIds.current.add(question.id);
      setHeard((count) => count + 1);
    }
    updateMediaSession(position);
    // La bonne réponse est demandée pendant la lecture : elle s'affiche sans attente après le silence.
    void loadReveal(question).catch(() => undefined);
    play(questionSegment(question));
  }

  function startThink() {
    setStepBoth('think');
    setThinkProgress(0);
    wait(THINK_MS, () => void startAnswer());
  }

  async function startAnswer() {
    const position = indexRef.current;
    const question = questionsRef.current[position];
    if (!question) return;
    stopAll();
    setStepBoth('answer');
    const mine = token.current;
    try {
      const reveal = await loadReveal(question);
      if (token.current !== mine || indexRef.current !== position) return;
      setReveals((previous) => ({ ...previous, [question.id]: reveal }));
      setRevealError(null);
      play(answerSegment(question, reveal));
    } catch (error) {
      if (token.current !== mine) return;
      setRevealError(errorMessage(error));
      startAfter();
    }
  }

  function startAfter() {
    setStepBoth('after');
    wait(AFTER_MS, () => next());
  }

  function next() {
    const position = indexRef.current + 1;
    if (position < questionsRef.current.length) startQuestion(position);
    else finish();
  }

  function finish() {
    stopAll();
    pausedRef.current = false;
    setPaused(false);
    setPhase('end');
    if (!finishTracked.current) {
      finishTracked.current = true;
      trackSeries('finish', 'listen', pathSlug);
    }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'none';
  }

  function begin(questions: PublicQuestion[]) {
    // L'élément audio est créé dans le geste : les extraits suivants peuvent ensuite se lancer seuls.
    audioRef.current ??= new Audio();
    // Hors ligne au départ : la voix du téléphone lit toute la séance, sans attendre des extraits qui n'arriveront pas.
    useServer.current = navigator.onLine && (speechStatusNow()?.available ?? false) && serverFailures.current < 2;
    questionsRef.current = questions;
    pausedRef.current = false;
    setPaused(false);
    setKnew({});
    setHeard(0);
    setFallback(false);
    finishTracked.current = false;
    setPhase('playing');
    trackSeries('start', 'listen', pathSlug);
    startQuestion(0);
  }

  async function listenMore() {
    setReloading(true);
    const result = await fetchQuestions();
    setReloading(false);
    if (typeof result === 'string') {
      setLoadError(result);
      return;
    }
    setLoaded(result);
    if (result.questions.length > 0) begin(result.questions);
  }

  function restartFromScratch() {
    heardIds.current.clear();
    void listenMore();
  }

  // ─── Commandes ────────────────────────────────────────────────────────────

  function pause() {
    if (pausedRef.current || phase !== 'playing') return;
    pausedRef.current = true;
    setPaused(true);
    if (engine.current === 'audio') audioRef.current?.pause();
    if (engine.current === 'browser') {
      // La voix du navigateur ne sait pas toujours se mettre en pause : on l'arrête et on reprendra au même mot.
      token.current += 1;
      window.speechSynthesis.cancel();
    }
    const current = timer.current;
    if (current?.id != null) {
      window.clearTimeout(current.id);
      current.id = null;
      current.remaining = Math.max(0, current.remaining - (Date.now() - current.startedAt));
    }
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  }

  function resume() {
    if (!pausedRef.current) return;
    pausedRef.current = false;
    setPaused(false);
    if (engine.current === 'audio') void audioRef.current?.play().catch(() => segmentRef.current && speakWithBrowser(segmentRef.current, 0));
    else if (engine.current === 'browser' && segmentRef.current) speakWithBrowser(segmentRef.current, spokenUpTo.current);
    else if (engine.current === 'wait') startTimer();
    else if (engine.current === 'pending' && segmentRef.current) play(segmentRef.current);
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
  }

  /** « Répéter » : relit ce qui vient d'être lu, la question ou la réponse avec son explication. */
  function repeat() {
    pausedRef.current = false;
    setPaused(false);
    if (stepRef.current === 'answer' || stepRef.current === 'after') void startAnswer();
    else startQuestion(indexRef.current);
  }

  function skip() {
    pausedRef.current = false;
    setPaused(false);
    next();
  }

  function answerKnown(value: boolean) {
    const question = questionsRef.current[indexRef.current];
    if (question) setKnew((previous) => ({ ...previous, [question.id]: value }));
    skip();
  }

  // Le point « Réfléchissez… » se remplit en 5 secondes, et s'arrête avec la pause.
  useEffect(() => {
    if (phase !== 'playing' || step !== 'think' || paused) return;
    const id = window.setInterval(() => {
      const current = timer.current;
      if (!current) return;
      const left = current.remaining - (Date.now() - current.startedAt);
      setThinkProgress(Math.min(1, Math.max(0, 1 - left / current.total)));
    }, 100);
    return () => window.clearInterval(id);
  }, [phase, step, paused]);

  // Écouteurs et écran verrouillé (API Media Session) : lecture, pause et question suivante.
  const actions = useRef({ resume, pause, skip });
  actions.current = { resume, pause, skip };
  useEffect(() => {
    if (phase !== 'playing' || !('mediaSession' in navigator)) return;
    const session = navigator.mediaSession;
    const handlers: [MediaSessionAction, () => void][] = [
      ['play', () => actions.current.resume()],
      ['pause', () => actions.current.pause()],
      ['nexttrack', () => actions.current.skip()],
    ];
    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler);
      } catch {
        // action non prise en charge par ce navigateur
      }
    }
    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // idem
        }
      }
    };
  }, [phase]);

  function updateMediaSession(position: number) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `Question ${position + 1} sur ${questionsRef.current.length}`,
      artist: 'Repère · Réviser en écoutant',
      album: topic?.title ?? questionsRef.current[position]?.topic.title ?? '',
    });
    navigator.mediaSession.playbackState = 'playing';
  }

  // À chaque question, l'écran revient en haut de la carte.
  useEffect(() => {
    if (phase === 'playing') stageRef.current?.scrollIntoView({ block: 'nearest' });
  }, [phase, index]);

  // ─── Affichage ────────────────────────────────────────────────────────────

  if (loadError && phase !== 'playing') {
    return (
      <Panel>
        <p role="alert">{loadError}</p>
        {/* Pas de rechargement de la page : hors ligne, il afficherait la page d'erreur du navigateur. */}
        <button
          type="button"
          onClick={() => {
            setLoadError(null);
            if (phase === 'end') void listenMore();
            else setLoadAttempt((n) => n + 1);
          }}
          className={buttonClasses('secondary', 'mt-4')}
        >
          Réessayer
        </button>
      </Panel>
    );
  }

  if (phase === 'end') {
    const unknown = questionsRef.current.filter((question) => knew[question.id] === false);
    return (
      <EndScreen
        pathSlug={pathSlug}
        topic={topic}
        heard={heard}
        unknown={unknown}
        reloading={reloading}
        onMore={() => void listenMore()}
        noMore={loaded !== null && loaded.questions.length === 0}
        access={loaded?.access ?? null}
        onRestart={restartFromScratch}
      />
    );
  }

  if (phase === 'welcome') {
    if (loaded && loaded.questions.length === 0) return <EmptyListen topic={topic} access={loaded.access} />;
    const count = loaded?.questions.length ?? QUESTIONS_PER_SESSION;
    const ready = loaded !== null && serverVoice !== null;
    return (
      <Panel>
        <OfflineBanner message="Pas de connexion internet. Les questions se chargeront dès le retour de la connexion." className="mb-4" />
        <p className="text-[1.25rem] font-bold leading-snug">Mettez vos écouteurs.</p>
        <p className="mt-2 text-courant">Le site lit la question, vous laisse réfléchir, puis donne la réponse.</p>
        <ul className="mt-4 grid gap-1.5 text-petit text-encre-doux">
          <li>
            {topic ? `Thème : ${topic.title}` : 'Des questions de tous les thèmes'} · {count} {plural(count, 'question', 'questions')}
          </li>
          <li>
            {serverVoice === false
              ? 'La voix de votre téléphone lit les questions : presque pas de données mobiles.'
              : `Environ ${Math.max(1, Math.round((count * 3) / 10))} Mo de données pour ${count} ${plural(count, 'question', 'questions')}. Avec le Wi-Fi, votre forfait mobile n’est pas utilisé.`}
          </li>
        </ul>
        <button
          type="button"
          disabled={!ready}
          aria-busy={!ready}
          onClick={() => loaded && begin(loaded.questions)}
          className={buttonClasses('primary', 'mt-6 min-h-14 w-full text-[1.1875rem] sm:w-auto sm:px-8')}
        >
          <NavIcon name="listen" className="size-6" />
          {ready ? 'Commencer l’écoute' : 'Préparation…'}
        </button>
        <SpeechRateChoice className="mt-5" />
      </Panel>
    );
  }

  const questions = questionsRef.current;
  const question = questions[index]!;
  const reveal = reveals[question.id];
  const revealed = (step === 'answer' || step === 'after') && reveal !== undefined;
  const correctText = reveal ? question.answers.find((answer) => answer.id === reveal.correctAnswerId)?.text : undefined;
  const place = question.type === 'ORIGINAL_SITUATION' ? knownScenePlace(question.scenePlace) : null;
  const status = paused
    ? 'En pause.'
    : step === 'question'
      ? 'Écoutez la question.'
      : step === 'think'
        ? 'Réfléchissez…'
        : step === 'answer'
          ? 'La bonne réponse est…'
          : '';

  return (
    <>
      <OfflineBanner
        message="Pas de connexion internet. Les questions déjà chargées continuent avec la voix de votre téléphone. Certaines réponses ne s’afficheront qu’au retour de la connexion."
        className="mb-2"
      />
      <div ref={stageRef} className="scroll-mt-2 overflow-clip rounded-carte border border-ligne bg-white shadow-carte">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-ligne px-4 py-2 text-petit sm:px-5 sm:py-3">
          <span className="font-bold text-encre-doux">{topic?.title ?? question.topic.title}</span>
          <span className="ml-auto whitespace-nowrap text-encre-doux">
            <span className="sr-only">Question </span>
            <strong className="text-encre tabular-nums">{index + 1}</strong> sur {questions.length}
          </span>
        </div>

        <div className="grid gap-3 px-4 pb-4 pt-3 sm:gap-4 sm:px-5 sm:pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <TypeTag type={question.type} />
            {question.inReview && <DraftTag />}
          </div>
          {/* Le lieu d'une mise en situation (R10), au-dessus de l'énoncé, comme dans le quiz. */}
          {place && <ScenePlaceBanner place={place} />}
          <h2 className="font-texte text-[1.4375rem] font-bold leading-snug tracking-normal sm:text-[1.625rem]">{question.statement}</h2>

          <ol className="grid gap-2 sm:gap-2.5" aria-label="Réponses proposées">
            {question.answers.map((answer, position) => {
              const state: OptionState = revealed
                ? answer.id === reveal.correctAnswerId
                  ? 'correct'
                  : 'dimmed'
                : highlight === position && step === 'question'
                  ? 'selected'
                  : 'idle';
              return (
                <li
                  key={answer.id}
                  className={`flex min-h-14 items-center gap-3 rounded-xl border-2 px-3.5 py-2.5 text-courant transition-colors ${
                    state === 'correct'
                      ? 'border-sapin-500 bg-sapin-50 font-bold'
                      : state === 'selected'
                        ? 'border-sapin-700 bg-sapin-50'
                        : state === 'dimmed'
                          ? 'border-ligne text-encre-doux'
                          : 'border-ligne'
                  }`}
                >
                  <AnswerLetter state={state} position={position} />
                  <span className="flex-1">
                    {answer.text}
                    {state === 'correct' && <span className="sr-only"> (bonne réponse)</span>}
                  </span>
                </li>
              );
            })}
          </ol>

          {/* Étape en cours, annoncée aux lecteurs d'écran ; le point se remplit pendant les 5 secondes de réflexion. */}
          <div className="flex min-h-8 items-center gap-2.5" role="status">
            {step === 'think' && (
              <span aria-hidden="true" className="relative grid size-7 flex-none place-items-center rounded-full border-2 border-sapin-500">
                <span
                  className="size-full rounded-full bg-sapin-500 transition-transform duration-100 ease-linear"
                  style={{ transform: `scale(${thinkProgress})` }}
                />
              </span>
            )}
            <span className={step === 'think' ? 'text-[1.125rem] font-bold text-sapin-700' : 'text-petit text-encre-doux'}>{status}</span>
          </div>

          {revealed && (
            <div className="grid gap-2">
              <p className="rounded-xl bg-sapin-50 px-4 py-3">
                La bonne réponse est : <strong>{correctText}</strong>
              </p>
              <p>{reveal.explanation}</p>
              <div className="grid gap-1.5 text-petit text-encre-doux">
                {reveal.answerSource && <SourceLine prefix="Source de la réponse :" source={reveal.answerSource} verifiedAt={reveal.verifiedAt} />}
                {question.statementSource && <SourceLine prefix="Énoncé repris de la" source={question.statementSource} />}
              </div>
            </div>
          )}

          {revealError && (
            <p role="alert" className="rounded-xl border border-ocre-500/40 bg-ocre-100 px-4 py-3 text-petit">
              {revealError}
            </p>
          )}

          {fallback && (
            <p className="rounded-xl bg-papier px-4 py-3 text-petit text-encre-doux">
              La voix du site n’est pas disponible pour le moment. La voix de votre téléphone prend le relais.
            </p>
          )}

          {step === 'after' && !revealError && (
            <div className="grid gap-2">
              <p className="text-petit text-encre-doux">
                Le saviez-vous ? C’est facultatif. {index + 1 < questions.length ? 'La question suivante arrive ensuite.' : ''}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => answerKnown(true)} className={buttonClasses('secondary', 'flex-1 sm:flex-none')}>
                  Je le savais
                </button>
                <button type="button" onClick={() => answerKnown(false)} className={buttonClasses('secondary', 'flex-1 sm:flex-none')}>
                  Je ne le savais pas
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Les trois commandes restent en bas de l'écran, à portée de pouce. */}
        <div className="sticky bottom-[var(--barre-basse,0px)] z-10 grid grid-cols-3 gap-2 border-t border-ligne bg-white/95 px-4 py-2 backdrop-blur sm:px-5 sm:py-3">
          <ControlButton label="Répéter" onClick={repeat}>
            <path d="M3 12a9 9 0 1 0 3-6.7" />
            <path d="M3 3v6h6" />
          </ControlButton>
          {paused ? (
            <ControlButton label="Reprendre" onClick={resume} primary>
              <path d="M7 4l13 8-13 8z" fill="currentColor" />
            </ControlButton>
          ) : (
            <ControlButton label="Pause" onClick={pause} primary>
              <path d="M8 5v14M16 5v14" strokeWidth={3.5} />
            </ControlButton>
          )}
          <ControlButton label="Suivante" onClick={skip}>
            <path d="M5 5l10 7-10 7z" fill="currentColor" />
            <path d="M19 5v14" strokeWidth={3} />
          </ControlButton>
        </div>

        <div className="border-t border-ligne bg-papier px-4 py-2 sm:px-5">
          <SpeechRateChoice />
        </div>
      </div>
    </>
  );
}

function ControlButton({
  label,
  onClick,
  primary = false,
  children,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-bouton px-2 text-petit font-bold transition-colors sm:flex-row sm:gap-2 sm:text-courant ${
        primary ? 'bg-sapin-700 text-white hover:bg-sapin-900' : 'border-2 border-ligne bg-white text-sapin-700 hover:border-sapin-500'
      }`}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-6 flex-none"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {children}
      </svg>
      {label}
    </button>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return <div className="rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-6">{children}</div>;
}

/** Même message que la fin des questions gratuites d'une série (EmptySeries de quiz.tsx), adapté à l'écoute. */
function LockedNotice({ locked }: { locked: number }) {
  if (locked <= 0) return null;
  return (
    <div className="mt-5 rounded-carte border border-ocre-100 bg-ocre-100/50 p-5 text-left">
      <p className="font-bold">
        {locked} autre{locked > 1 ? 's' : ''} question{locked > 1 ? 's' : ''} {locked > 1 ? 'vous attendent' : 'vous attend'} avec le Premium.
      </p>
      <p className="mt-1 text-petit">
        L’offre gratuite ouvre une partie des questions de chaque thème et un examen blanc. Le Premium ouvre toutes les questions et des examens
        blancs illimités, pour un paiement unique.
      </p>
      <OfferLink place="quiz" className={buttonClasses('secondary', 'mt-4 text-petit')}>
        Voir le pass Premium
      </OfferLink>
    </div>
  );
}

function EmptyListen({ topic, access }: { topic: { title: string } | null; access: TrainingAccess | null }) {
  const locked = access?.locked ?? 0;
  return (
    <Panel>
      <p>
        {locked > 0
          ? `Vous avez écouté toutes les questions gratuites ${topic ? 'de ce thème' : 'de ce parcours'}.`
          : `Les questions ${topic ? 'de ce thème' : 'de ce parcours'} sont encore en préparation.`}
      </p>
      <LockedNotice locked={locked} />
      <Link href="/entrainement" className={buttonClasses('secondary', 'mt-4')}>
        Choisir un autre thème
      </Link>
    </Panel>
  );
}

/**
 * Fin de l'écoute : ce qui a été écouté, et quoi faire ensuite. Les questions « Je ne le savais pas » se refont en
 * vraie série de questions, sur ces questions précises (série mélangée avec `ids`, mêmes droits que d'habitude).
 */
function EndScreen({
  pathSlug,
  topic,
  heard,
  unknown,
  reloading,
  onMore,
  noMore,
  access,
  onRestart,
}: {
  pathSlug: string;
  topic: { slug: string; title: string } | null;
  heard: number;
  unknown: PublicQuestion[];
  reloading: boolean;
  onMore: () => void;
  noMore: boolean;
  access: TrainingAccess | null;
  onRestart: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Panel>
      <h2 ref={headingRef} tabIndex={-1} className="font-texte text-[1.375rem] font-bold tracking-normal">
        Vous avez écouté {heard} {plural(heard, 'question', 'questions')}.
      </h2>

      {unknown.length > 0 && (
        <section className="mt-5 rounded-carte bg-papier p-4" aria-labelledby="a-refaire">
          <h3 id="a-refaire" className="font-texte text-courant font-bold tracking-normal">
            {unknown.length > 1 ? `Les ${unknown.length} questions que vous ne saviez pas` : 'La question que vous ne saviez pas'}
          </h3>
          <ul className="mt-2 grid gap-1.5 text-petit">
            {unknown.map((question) => (
              <li key={question.id} className="flex gap-2">
                <span aria-hidden="true" className="mt-2 size-1.5 flex-none rounded-full bg-ocre-500" />
                <span>{question.statement}</span>
              </li>
            ))}
          </ul>
          <Link
            href={`/entrainement/${pathSlug}/melange?ids=${unknown.map((question) => question.id).join(',')}`}
            className={buttonClasses('secondary', 'mt-4 w-full sm:w-auto')}
          >
            {unknown.length > 1
              ? `Refaire en questions les ${unknown.length} que vous ne saviez pas`
              : 'Refaire en question celle que vous ne saviez pas'}
          </Link>
        </section>
      )}

      {noMore ? (
        <div className="mt-5">
          <p>
            {(access?.locked ?? 0) > 0
              ? `Vous avez écouté toutes les questions gratuites ${topic ? 'de ce thème' : 'de ce parcours'}.`
              : 'Vous avez écouté toutes les questions disponibles.'}
          </p>
          <button type="button" onClick={onRestart} disabled={reloading} className={buttonClasses('primary', 'mt-4')}>
            Réécouter depuis le début
          </button>
          <LockedNotice locked={access?.locked ?? 0} />
        </div>
      ) : (
        <button
          type="button"
          onClick={onMore}
          disabled={reloading}
          aria-busy={reloading}
          className={buttonClasses('primary', 'mt-6 w-full sm:w-auto')}
        >
          <NavIcon name="listen" className="size-5" />
          {reloading ? 'Chargement…' : `Écouter ${QUESTIONS_PER_SESSION} autres questions`}
        </button>
      )}
      <div className="mt-3">
        <Link href={`/entrainement?parcours=${pathSlug}`} className={buttonClasses('quiet')}>
          Arrêter pour aujourd’hui
        </Link>
      </div>
    </Panel>
  );
}
