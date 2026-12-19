'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { getJson } from '@/lib/client';
import { CUSTOM_MODE_NOTICE, REAL_MODE_LABEL, durationLabel, optionsSummary } from '@/lib/exam-modes';
import { frenchDateFormat } from '@/lib/labels';
import { externalUrl } from '@/lib/navigation';
import { ladderSentence } from '@/lib/plans';
import type { ExamCorrection, ExamQuestion, ExamTemplateSummary, ExamView, Plan } from '@/lib/types';
import { buttonClasses } from './button';
import { useAccount } from './header-menu';
import { CorrectBadge, RetryBadge } from './icons';
import { OfferLink } from './premium/offer-link';
import { ShareWithFriend, ProposeToAssociation } from './share/share-actions';
import { SourceLine, StatementText, TypeTag } from './question-ui';
import { ScenePlaceBanner, knownScenePlace } from './scene-place';
import { SpeakButton } from './speak-button';

// Résultat d'un examen blanc (E11) et sa correction, séparés de components/exam-session.tsx (l'épreuve elle-même).

/** Lieu de la scène (R10) : seulement pour une mise en situation, et seulement s'il est connu du site. */
const placeOf = (question: ExamQuestion) => (question.type === 'ORIGINAL_SITUATION' ? knownScenePlace(question.scenePlace) : null);

const dateFormat = frenchDateFormat({
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Résultat (E11) : seuil atteint ou non, sans jamais laisser croire à une réussite officielle. Ordre pensé pour
 * apprendre d'abord (R6) : le score, un plan de 3 séries, le détail par thème, la correction repliée par thème, et
 * seulement ensuite l'offre et l'encart pour les associations.
 */
export function ExamResultView({ exam, lostAnswers = 0 }: { exam: ExamView; lostAnswers?: number }) {
  const result = exam.result!;
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  // Après l'examen gratuit, c'est le moment où l'on veut s'entraîner encore : on dit simplement ce que le Premium ajoute.
  const [examAccess, setExamAccess] = useState<ExamTemplateSummary['access'] | null>(null);
  const [template, setTemplate] = useState<Pick<ExamTemplateSummary, 'questionCount' | 'durationSeconds'> | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getJson<ExamTemplateSummary>(`/api/exams/template?${new URLSearchParams({ path: exam.path.slug })}`, { signal: controller.signal })
      .then((summary) => {
        setExamAccess(summary.access);
        setTemplate({
          questionCount: summary.questionCount,
          durationSeconds: summary.durationSeconds,
        });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [exam.path.slug]);
  const freeExamsLeft = examAccess && !examAccess.premium ? examAccess.freeExamsLeft : null;
  const canStartAnother = examAccess !== null && (examAccess.premium || (examAccess.freeExamsLeft ?? 0) > 0);
  // Date d'examen saisie par la personne (Mon suivi, Mon compte) : une phrase factuelle dans l'offre (P2-4).
  const me = useAccount();

  // Page d'avis publique (Google, Trustpilot…), si l'équipe en a configuré une, et le prix du pass pour l'offre.
  const [reviewUrl, setReviewUrl] = useState<string | null>(null);
  const [offer, setOffer] = useState<{
    ladder: string;
    freePerTopic: number;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getJson<{
      reviewUrl: string | null;
      plans: Plan[];
      free: { questionsPerTopic: number };
    }>('/api/plans', { signal: controller.signal })
      .then((plans) => {
        setReviewUrl(externalUrl(plans.reviewUrl) ?? null);
        if (plans.plans.length > 0)
          setOffer({
            ladder: ladderSentence(plans.plans),
            freePerTopic: plans.free.questionsPerTopic,
          });
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);
  // Questions du parcours : toutes, celles déjà vues, et celles qu'ouvre le compte gratuit (les nombres viennent de l'API).
  const [questionCount, setQuestionCount] = useState<{
    total: number;
    seen: number;
    perTopic: number[];
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    getJson<{
      totals: { questions: number; seen: number };
      topics: { total: number }[];
    }>(`/api/progress?${new URLSearchParams({ path: exam.path.slug })}`, {
      signal: controller.signal,
    })
      .then((progress) =>
        setQuestionCount({
          total: progress.totals.questions,
          seen: progress.totals.seen,
          perTopic: progress.topics.map((topic) => topic.total),
        }),
      )
      .catch(() => undefined);
    return () => controller.abort();
  }, [exam.path.slug]);
  const examDateLine = me?.examDate && questionCount ? examDateSentence(me.examDate, questionCount.total - questionCount.seen) : null;
  const freeOpen = offer && questionCount ? questionCount.perTopic.reduce((sum, total) => sum + Math.min(total, offer.freePerTopic), 0) : null;

  const questionsById = new Map(exam.questions.map((question) => [question.id, question]));
  const mistakes = result.corrections.filter((correction) => !correction.correct);
  const successes = result.corrections.filter((correction) => correction.correct);
  const weakest = result.byTopic
    .filter((topic) => topic.correct < topic.total)
    .sort((a, b) => a.correct / a.total - b.correct / b.total)
    .slice(0, 2);
  const percent = Math.round((result.score / result.total) * 100);
  const custom = exam.mode === 'custom';
  const missing = result.passThreshold - result.score;
  // Moins de la moitié des bonnes réponses : on ne répète pas l'écart au seuil, on parle d'un premier repère.
  const farFromThreshold = result.score * 2 < result.total;

  // Erreurs regroupées par thème, dans l'ordre du détail « Par thème ».
  const mistakesByTopic = result.byTopic
    .map((topic) => ({
      topic,
      corrections: mistakes.filter((correction) => questionsById.get(correction.questionId)?.topic.slug === topic.slug),
    }))
    .filter((group) => group.corrections.length > 0);

  const plan = [
    ...weakest.map((topic) => ({
      href: `/entrainement/${exam.path.slug}/${topic.slug}`,
      label: topic.title,
      detail: `${topic.correct} / ${topic.total} à l’examen blanc`,
    })),
    {
      href: `/entrainement/${exam.path.slug}/revisions`,
      label: 'Mes révisions',
      detail:
        mistakes.length > 0
          ? `Vos ${mistakes.length} question${mistakes.length > 1 ? 's' : ''} à revoir y sont ajoutée${mistakes.length > 1 ? 's' : ''}`
          : 'Les questions qu’il est temps de revoir',
    },
  ];

  return (
    <div className="grid gap-6">
      {/* Réponses données pendant une coupure, arrivées après la fin du temps : on le dit, sans le cacher. */}
      {lostAnswers > 0 && (
        <p role="status" className="rounded-xl border border-ocre-500/40 bg-ocre-100 px-4 py-3 text-petit">
          {lostAnswers > 1
            ? `${lostAnswers} réponses données pendant la coupure de connexion n’ont pas pu être enregistrées : le temps était écoulé. Elles comptent comme des questions sans réponse.`
            : 'Une réponse donnée pendant la coupure de connexion n’a pas pu être enregistrée : le temps était écoulé. Elle compte comme une question sans réponse.'}
        </p>
      )}
      <section className="rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-8">
        <p className="text-petit font-bold uppercase tracking-[0.06em] text-encre-doux">
          Résultat de l’examen blanc · {exam.endedAt ? dateFormat.format(new Date(exam.endedAt)) : ''}
        </p>
        {/* Sur téléphone, le cercle et le titre côte à côte : le plan de révision arrive plus vite à l'écran. */}
        <div className="mt-4 grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-3 sm:mt-5 sm:gap-x-6">
          <div
            role="img"
            aria-label={`${result.score} bonnes réponses sur ${result.total}`}
            className="grid size-28 place-items-center rounded-full sm:row-span-2 sm:size-36"
            style={{
              // Examen personnalisé : pas de verdict, le cercle montre seulement la part de bonnes réponses.
              background: `conic-gradient(${custom || result.thresholdReached ? 'var(--color-sapin-500)' : 'var(--color-ocre-500)'} 0 ${percent}%, var(--color-ligne) ${percent}% 100%)`,
            }}
          >
            <div className="grid size-[5.5rem] place-content-center rounded-full bg-white text-center sm:size-28">
              <strong className="font-titre text-[2rem] leading-none tabular-nums sm:text-[2.25rem]">{result.score}</strong>
              <span className="text-petit text-encre-doux">sur {result.total}</span>
            </div>
          </div>
          {custom ? (
            <>
              <h1 ref={headingRef} tabIndex={-1} className="self-center text-[1.625rem] leading-tight sm:self-end sm:text-[2rem]">
                {result.score} bonne{result.score > 1 ? 's' : ''} réponse
                {result.score > 1 ? 's' : ''} sur {result.total}
              </h1>
              {/* Examen personnalisé (décision n° 34) : le nombre de bonnes réponses, sans badge « seuil atteint ». */}
              <div className="col-span-2 grid gap-2 sm:col-span-1 sm:col-start-2 sm:self-start">
                <p className="rounded-r-lg border-l-4 border-ocre-500 bg-ocre-100 px-4 py-2.5 font-bold">{CUSTOM_MODE_NOTICE}</p>
                <p className="text-encre-doux">Vos réglages : {optionsSummary(exam.options, exam.durationSeconds)}.</p>
                <p>
                  Le meilleur repère reste un examen dans les conditions réelles
                  {template ? ` : ${template.questionCount} questions en ${durationLabel(template.durationSeconds)}, sans aide` : ''}.
                </p>
                {canStartAnother && (
                  <Link
                    href={`/examen-blanc?parcours=${exam.path.slug}`}
                    className={buttonClasses('secondary', 'mt-1 w-full sm:w-auto sm:justify-self-start')}
                  >
                    Passer l’examen « {REAL_MODE_LABEL} »
                  </Link>
                )}
              </div>
            </>
          ) : (
            <>
              <h1 ref={headingRef} tabIndex={-1} className="self-center text-[1.625rem] leading-tight sm:self-end sm:text-[2rem]">
                {result.thresholdReached ? 'Seuil atteint' : 'Seuil pas encore atteint'}
              </h1>
              <div className="col-span-2 sm:col-span-1 sm:col-start-2 sm:self-start">
                <p className="text-encre-doux">
                  Le seuil est de {result.passThreshold} bonnes réponses sur {result.total}.
                </p>
                <p className="mt-2">
                  {result.thresholdReached
                    ? 'Continuez à réviser pour garder ce niveau le jour de l’examen.'
                    : farFromThreshold
                      ? 'C’est un premier repère. Beaucoup de questions sont nouvelles pour vous : commencez par les thèmes ci-dessous.'
                      : `Il vous manque ${missing} bonne${missing > 1 ? 's' : ''} réponse${missing > 1 ? 's' : ''}. Voici par où commencer.`}
                </p>
              </div>
            </>
          )}
        </div>
        <p className="mt-5 rounded-r-lg border-l-4 border-ocre-500 bg-ocre-100 px-4 py-3 text-petit sm:mt-6">
          C’est un entraînement. Seul l’examen officiel donne l’attestation de réussite.
        </p>
      </section>

      <section aria-labelledby="plan" className="rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-6">
        <h2 id="plan" className="text-[1.375rem]">
          Votre plan : {plan.length} série{plan.length > 1 ? 's' : ''}
        </h2>
        <ol className="mt-4 grid gap-3">
          {plan.map((step, position) => (
            <li key={step.href}>
              <Link
                href={step.href}
                className={buttonClasses(position === 0 ? 'primary' : 'secondary', 'min-h-14 w-full justify-start gap-3 py-2.5 text-left')}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-8 flex-none place-items-center rounded-full border-2 font-bold ${position === 0 ? 'border-white/70' : 'border-current'}`}
                >
                  {position + 1}
                </span>
                <span className="grid flex-1">
                  <span>{step.label}</span>
                  <span className={`text-petit font-normal ${position === 0 ? 'text-white/90' : 'text-encre-doux'}`}>{step.detail}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-petit text-encre-doux">Les questions sans réponse vous seront proposées dans vos prochaines séries.</p>
      </section>

      <section aria-labelledby="par-theme" className="rounded-carte border border-ligne bg-white p-6 shadow-carte">
        <h2 id="par-theme" className="text-[1.375rem]">
          Par thème
        </h2>
        <ul className="mt-4 grid gap-3">
          {result.byTopic.map((topic) => {
            const ratio = topic.total > 0 ? topic.correct / topic.total : 0;
            return (
              <li key={topic.slug} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-petit">
                <span>{topic.title}</span>
                <span className="tabular-nums text-encre-doux">
                  {topic.correct} / {topic.total}
                </span>
                <span className="col-span-2 h-2 overflow-hidden rounded-full bg-ligne">
                  <span
                    className={`block h-full rounded-full ${ratio >= 0.8 ? 'bg-sapin-500' : 'bg-ocre-500'}`}
                    style={{ width: `${ratio * 100}%` }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="correction" className="grid gap-3">
        <h2 id="correction" className="text-[1.375rem]">
          La correction
        </h2>
        <p className="text-encre-doux">Touchez un thème pour lire les corrections, avec la bonne réponse et son explication.</p>
        {mistakes.length === 0 && <p>Aucune question à revoir : toutes vos réponses sont justes.</p>}
        {mistakesByTopic.map((group) => (
          <CorrectionGroup
            key={group.topic.slug}
            title={`${group.topic.title} : ${group.corrections.length} question${group.corrections.length > 1 ? 's' : ''} à revoir`}
            corrections={group.corrections}
            questionsById={questionsById}
          />
        ))}
        {successes.length > 0 && (
          <CorrectionGroup
            title={`Vos bonnes réponses : ${successes.length} question${successes.length > 1 ? 's' : ''} réussie${successes.length > 1 ? 's' : ''}`}
            corrections={successes}
            questionsById={questionsById}
            tone="success"
          />
        )}
      </section>

      {/* Après la correction, et jamais sous la moitié des bonnes réponses : une suite possible, pas une réponse à un échec. */}
      {freeExamsLeft !== null && !farFromThreshold && (
        <div className="rounded-carte border border-ocre-100 bg-ocre-100/50 p-5">
          {freeOpen !== null && questionCount ? (
            <>
              <p className="font-bold">
                Le compte gratuit ouvre {freeOpen} questions sur {questionCount.total}.
              </p>
              {examDateLine && <p className="mt-1">{examDateLine}</p>}
              <p className="mt-1 text-petit">
                L’examen tire ses questions dans toute la liste officielle. Le pass Premium ouvre les {questionCount.total} questions de votre
                parcours et autant d’examens blancs que vous voulez.
              </p>
            </>
          ) : (
            <>
              <p className="font-bold">Envie de refaire un examen blanc ?</p>
              {examDateLine && <p className="mt-1">{examDateLine}</p>}
              <p className="mt-1 text-petit">Le pass Premium ouvre toutes les questions de votre parcours et des examens blancs illimités.</p>
            </>
          )}
          {offer && <p className="mt-2 text-petit font-bold">{offer.ladder}, une seule fois. Sans abonnement.</p>}
          <OfferLink place="resultat-examen" path={exam.path.slug} className={buttonClasses('primary', 'mt-3 text-petit')}>
            Voir le pass Premium
          </OfferLink>
        </div>
      )}
      {freeExamsLeft !== null && <ProposeToAssociation />}
      {result.thresholdReached === true && (
        <>
          <ShareWithFriend />
          {reviewUrl && (
            <p className="text-petit">
              Le site vous aide ?{' '}
              <a href={reviewUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-sapin-700 underline underline-offset-4">
                Laissez un avis public
              </a>{' '}
              : il aide d’autres candidats à choisir.
            </p>
          )}
        </>
      )}

      <div className="flex flex-wrap gap-3">
        {freeExamsLeft === 0 ? (
          <Link href={plan[0]!.href} className={buttonClasses('secondary')}>
            Faire ma première série
          </Link>
        ) : (
          <Link href={`/examen-blanc?parcours=${exam.path.slug}`} className={buttonClasses('secondary')}>
            Repasser un examen blanc
          </Link>
        )}
        <Link href="/espace" className={buttonClasses('quiet', 'min-h-11')}>
          Mon suivi
        </Link>
      </div>
    </div>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Date d'examen dans l'offre (audit conversion, P2-4) : « Votre examen est dans 21 jours. Il vous reste 171 questions à
 * voir. » Deux faits, jamais une prédiction. Rien si la date est passée ou si c'est aujourd'hui.
 */
function examDateSentence(examDate: string, unseen: number): string | null {
  const now = new Date();
  const days = Math.round((Date.parse(examDate.slice(0, 10)) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY_MS);
  if (!Number.isFinite(days) || days < 1) return null;
  const when = days === 1 ? 'demain' : `dans ${days} jours`;
  const rest =
    unseen > 0 ? `Il vous reste ${unseen} question${unseen > 1 ? 's' : ''} à voir.` : 'Vous avez déjà vu toutes les questions de votre parcours.';
  return `Votre examen est ${when}. ${rest}`;
}

/** Nombre de corrections montrées à l'ouverture d'un groupe, puis à chaque « Voir les suivantes ». */
const CORRECTIONS_STEP = 5;

/**
 * Un groupe de corrections replié (un thème, ou les bonnes réponses). À l'ouverture, 5 corrections, puis les suivantes
 * par 5 : personne ne lit 30 corrections d'affilée sur un téléphone.
 */
function CorrectionGroup({
  title,
  corrections,
  questionsById,
  tone = 'review',
}: {
  title: string;
  corrections: ExamCorrection[];
  questionsById: Map<number, ExamQuestion>;
  tone?: 'review' | 'success';
}) {
  const [visible, setVisible] = useState(CORRECTIONS_STEP);
  const rest = corrections.length - visible;
  const next = Math.min(CORRECTIONS_STEP, rest);
  return (
    <details className="group rounded-carte border border-ligne bg-white open:shadow-carte">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 font-bold [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2">
          {tone === 'success' ? (
            <CorrectBadge className="size-5 flex-none text-sapin-700" />
          ) : (
            <RetryBadge className="size-5 flex-none text-ocre-700" />
          )}
          {title}
        </span>
        <span
          aria-hidden="true"
          className="grid size-8 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700 transition-transform group-open:rotate-45"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </summary>
      <div className="grid gap-3 border-t border-ligne px-3 py-4 sm:px-5">
        {corrections.slice(0, visible).map((correction) => (
          <CorrectionCard key={correction.questionId} correction={correction} question={questionsById.get(correction.questionId)} />
        ))}
        {rest > 0 && (
          <button
            type="button"
            onClick={() => setVisible((count) => count + CORRECTIONS_STEP)}
            className={buttonClasses('secondary', 'justify-self-start')}
          >
            Voir {next > 1 ? `les ${next} suivantes` : 'la suivante'}
          </button>
        )}
      </div>
    </details>
  );
}

function CorrectionCard({ correction, question }: { correction: ExamCorrection; question: ExamQuestion | undefined }) {
  if (!question) return null;
  const place = placeOf(question);
  const chosen = question.answers.find((answer) => answer.id === correction.chosenAnswerId);
  const right = question.answers.find((answer) => answer.id === correction.correctAnswerId);
  return (
    <article className="grid gap-3 rounded-xl border border-ligne bg-papier p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2 text-petit text-encre-doux">
        <span>Question {correction.position + 1}</span>
        <TypeTag type={question.type} />
      </div>
      {place && <ScenePlaceBanner place={place} className="justify-self-start" />}
      <h3 className="text-courant font-bold leading-snug">
        <StatementText statement={question.statement} type={question.type} />
      </h3>
      <p className={`flex items-start gap-2 font-bold ${correction.correct ? 'text-sapin-700' : 'text-brique-700'}`}>
        {correction.correct ? <CorrectBadge className="size-5 flex-none" /> : <RetryBadge className="size-5 flex-none" />}
        <span>{correction.correct ? 'Bonne réponse' : chosen ? `Votre réponse : ${chosen.text}` : 'Pas de réponse'}</span>
      </p>
      {!correction.correct && right && (
        <p>
          La bonne réponse est : <strong>{right.text}</strong>
        </p>
      )}
      <p className="text-encre-doux">{correction.explanation}</p>
      {correction.sheet && (
        <p className="text-petit">
          Pour aller plus loin :{' '}
          <Link
            href={`/fiches/${correction.sheet.slug}`}
            className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4"
          >
            fiche « {correction.sheet.title} »
          </Link>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {correction.answerSource ? <SourceLine prefix="Source :" source={correction.answerSource} /> : <span />}
        <SpeakButton
          text={`${right ? `La bonne réponse est : ${right.text}. ` : ''}${correction.explanation}`}
          src={`/api/speech/correction/${correction.questionId}`}
          label="Écouter"
        />
      </div>
    </article>
  );
}
