import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClasses } from '@/components/button';
import { ArrowRightIcon } from '@/components/icons';
import { MasteryBar, MasteryLegend, RETAINED_EXPLANATION } from '@/components/mastery-bar';
import { nextStep } from '@/lib/next-step';
import { ScoreHistory } from '@/components/score-history';
import { PathSwitcher } from '@/components/path-switcher';
import { ApiError, apiGet, choosePath } from '@/lib/api';
import { SERVICE_UNAVAILABLE } from '@/lib/errors';
import { CUSTOM_MODE_LABEL } from '@/lib/exam-modes';
import { frenchDateFormat, plural } from '@/lib/labels';
import type { PathSummary, Progress } from '@/lib/types';
import { Breadcrumbs } from '@/components/breadcrumbs';

export const metadata: Metadata = { title: 'Détail par thème', robots: { index: false } };
export const dynamic = 'force-dynamic';

const dayFormat = frenchDateFormat({ weekday: 'long', day: 'numeric', month: 'long' });
const dateFormat = frenchDateFormat({ day: 'numeric', month: 'long' });

// Progression (E13) : ce qui est acquis, ce qui reste à revoir, et la prochaine étape utile.
// Aucune promesse ni prédiction de réussite.
export default async function ProgressPage({ searchParams }: { searchParams: Promise<{ parcours?: string }> }) {
  const { parcours } = await searchParams;
  let progress: Progress | null = null;
  let open: PathSummary[] = [];
  let error: string | null = null;
  try {
    const chosen = await choosePath(parcours);
    open = chosen.open;
    if (chosen.path) progress = await apiGet<Progress>(`/api/progress?path=${chosen.path.slug}`, { personal: true });
  } catch (caught) {
    error = caught instanceof ApiError ? caught.message : SERVICE_UNAVAILABLE;
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <Breadcrumbs items={[{ name: 'Mon suivi', href: '/espace' }, { name: 'Détail par thème', href: '/progression' }]} structuredData={false} />
      <h1 className="mt-2 text-[2.125rem] leading-tight sm:text-[2.75rem]">Où en êtes-vous ?</h1>

      {error || !progress ? (
        <p role="alert" className="mt-8 rounded-carte border border-brique-200 bg-brique-100 p-5">
          {error ?? 'Aucun parcours n’est ouvert pour le moment.'}
        </p>
      ) : (
        <>
          <PathSwitcher paths={open} current={progress.path.slug} hrefFor={(slug) => `/progression?parcours=${slug}`} />
          <Content progress={progress} />
        </>
      )}
    </div>
  );
}

function Content({ progress }: { progress: Progress }) {
  const { totals, recommendation, path } = progress;
  const step = nextStep(progress);

  return (
    <>
      <p className="mt-3 max-w-2xl text-encre-doux">
        Parcours : {path.title}. Votre progression est enregistrée sur cet appareil. {RETAINED_EXPLANATION}
      </p>

      {/* Deux compteurs par ligne sur téléphone : la prochaine étape arrive plus vite à l'écran. */}
      <dl className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat value={`${totals.known} / ${totals.questions}`} label={totals.known > 1 ? 'questions réussies' : 'question réussie'} />
        <Stat value={String(totals.mastered)} label={totals.mastered > 1 ? 'questions retenues' : 'question retenue'} />
        <Stat
          value={String(totals.toReview)}
          label={totals.toReview > 1 ? 'questions à revoir maintenant' : 'question à revoir maintenant'}
          highlight={totals.toReview > 0}
        />
        <Stat value={String(totals.favorites)} label={totals.favorites > 1 ? 'questions en favoris' : 'question en favori'} />
      </dl>
      {(totals.favorites > 0 || totals.errors > 0) && (
        <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-petit">
          {totals.errors > 0 && (
            <Link href={`/entrainement/${path.slug}/erreurs`} className="text-sapin-700 underline underline-offset-4">
              {totals.errors > 1 ? `Revoir mes ${totals.errors} erreurs` : 'Revoir mon erreur'}
            </Link>
          )}
          {totals.favorites > 0 && (
            <Link href={`/entrainement/${path.slug}/favoris`} className="text-sapin-700 underline underline-offset-4">
              Retravailler mes favoris
            </Link>
          )}
        </p>
      )}

      <section aria-labelledby="conseil" className="mt-8 flex flex-col items-start gap-4 rounded-carte bg-sapin-50 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="conseil" className="text-[1.375rem]">
            Prochaine étape
          </h2>
          <p className="mt-1">{step.text}</p>
          {progress.nextReviewAt && recommendation.kind !== 'review' && (
            <p className="mt-1 text-petit text-encre-doux">Prochaines révisions : {dayFormat.format(new Date(progress.nextReviewAt))}.</p>
          )}
        </div>
        <Link href={step.href} className={buttonClasses('primary', 'flex-none')}>
          {step.label}
          <ArrowRightIcon />
        </Link>
      </section>

      <section aria-labelledby="themes" className="mt-10">
        <h2 id="themes" className="text-[1.5rem]">
          Par thème
        </h2>
        <MasteryLegend className="mt-2" />
        <ul className="mt-4 grid gap-3">
          {progress.topics.map((topic) => (
            <li key={topic.slug} className="grid gap-2 rounded-xl border border-ligne bg-white px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <Link href={`/entrainement/${path.slug}/${topic.slug}`} className="font-bold hover:text-sapin-700 hover:underline">
                  {topic.title}
                </Link>
                <span className="text-petit text-encre-doux">
                  <strong className="text-encre tabular-nums">{topic.known}</strong> réussies · {topic.mastered} retenues · {topic.total - topic.seen} pas
                  encore vues
                </span>
              </div>
              <MasteryBar total={topic.total} seen={topic.seen} known={topic.known} mastered={topic.mastered} label={`Questions réussies, ${topic.title}`} />
              {topic.toReview > 0 && <p className="text-petit font-bold text-ocre-700">{plural(topic.toReview, 'question')} à revoir</p>}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="examens" className="mt-10">
        <h2 id="examens" className="text-[1.5rem]">
          Examens blancs
        </h2>
        {progress.exams.length === 0 ? (
          <p className="mt-3 text-encre-doux">
            Aucun examen blanc pour l’instant.{' '}
            <Link href={`/examen-blanc?parcours=${path.slug}`} className="text-sapin-700 underline underline-offset-4">
              Passer un examen blanc
            </Link>
          </p>
        ) : (
          <>
            {/* Le graphique compare au seuil : seulement les examens passés comme le jour de l'examen (décision n° 34). */}
            {progress.exams.filter((exam) => exam.mode !== 'custom').length >= 2 && (
              <ScoreHistory exams={progress.exams.filter((exam) => exam.mode !== 'custom')} />
            )}
            <ul className="mt-4 grid gap-2">
              {progress.exams.map((exam) => (
                <li key={exam.id}>
                  <Link
                    href={`/examen-blanc/${exam.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ligne bg-white px-4 py-3 hover:border-sapin-700"
                  >
                    <span className="text-encre-doux">{dateFormat.format(new Date(exam.endedAt))}</span>
                    <span className="flex items-center gap-3">
                      <strong className="tabular-nums">
                        {exam.score} / {exam.total}
                      </strong>
                      {exam.mode === 'custom' ? (
                        <span className="rounded-full border border-ligne bg-papier px-2.5 py-0.5 text-petit font-bold text-encre-doux">
                          {CUSTOM_MODE_LABEL}
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-petit font-bold ${exam.thresholdReached ? 'bg-sapin-50 text-sapin-700' : 'bg-ocre-100 text-ocre-700'}`}
                        >
                          {exam.thresholdReached ? 'Seuil atteint' : 'Seuil pas encore atteint'}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  );
}

function Stat({ value, label, highlight = false }: { value: string; label: string; highlight?: boolean }) {
  return (
    <div className={`flex flex-col-reverse justify-end rounded-carte border bg-white p-4 sm:p-5 ${highlight ? 'border-ocre-500' : 'border-ligne'}`}>
      <dt className="mt-1 text-petit text-encre-doux">{label}</dt>
      <dd className="font-titre text-[1.75rem] font-semibold leading-none tabular-nums sm:text-[2rem]">{value}</dd>
    </div>
  );
}
