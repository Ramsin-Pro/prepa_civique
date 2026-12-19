import Link from 'next/link';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { buttonClasses } from '@/components/button';
import { DailyCard } from '@/components/daily-card';
import { ArrowRightIcon } from '@/components/icons';
import { NavIcon, type NavIconName } from '@/components/nav-icons';
import { PathSwitcher } from '@/components/path-switcher';
import { ThemeRoute } from '@/components/theme-route';
import { ApiError, apiGet, getMe } from '@/lib/api';
import { SERVICE_UNAVAILABLE } from '@/lib/errors';
import { plural } from '@/lib/labels';
import { nextStep } from '@/lib/next-step';
import { pageMetadata } from '@/lib/seo';
import type { PathSummary, Progress, TopicProgress } from '@/lib/types';

export const metadata = pageMetadata({
  title: 'Entraînement',
  description:
    'Essayez 40 questions sans inscription, puis entraînez-vous à l’examen civique thème par thème avec un compte gratuit : questions au format officiel, réponses expliquées simplement avec leur source, révisions au bon moment.',
  path: '/entrainement',
});

// Le contenu et la progression changent à chaque réponse : la page est rendue à chaque visite.
export const dynamic = 'force-dynamic';

const SERIES_SIZE = 10;
const SECONDS_PER_QUESTION = 30;

const estimate = (questions: number) => `environ ${Math.max(1, Math.round((questions * SECONDS_PER_QUESTION) / 60))} min`;

type FreeTier = { questionsPerTopic: number; exams: number; anonymousTrialQuestions?: number };

/**
 * Entraînement (E07) : un seul parcours à la fois (celui du compte par défaut), pour ne pas noyer la personne.
 * D'abord la prochaine étape, puis les thèmes du programme, puis les autres façons de s'entraîner.
 */
export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ parcours?: string }> }) {
  const { parcours } = await searchParams;
  let paths: PathSummary[] = [];
  let progress: Progress | null = null;
  let error: string | null = null;
  const [me, free] = await Promise.all([
    getMe(),
    apiGet<{ free: FreeTier }>('/api/plans')
      .then((catalog) => catalog.free)
      .catch(() => null),
  ]);
  // Offre gratuite (E07) : ce qui est gratuit et ce qui est Premium est dit avant de commencer.
  const freeLimit = me?.premium.active ? null : (free?.questionsPerTopic ?? null);
  try {
    paths = await apiGet<PathSummary[]>('/api/paths');
  } catch (caught) {
    error = caught instanceof ApiError ? caught.message : SERVICE_UNAVAILABLE;
  }
  const open = paths.filter((path) => path.active);
  const upcoming = paths.filter((path) => !path.active);
  const path =
    open.find((candidate) => candidate.slug === parcours) ?? open.find((candidate) => candidate.slug === me?.path?.slug) ?? open[0] ?? null;
  if (path) {
    progress = await apiGet<Progress>(`/api/progress?path=${path.slug}`, { personal: true }).catch(() => null);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:py-12">
      <Breadcrumbs items={[{ name: 'Entraînement', href: '/entrainement' }]} />
      <h1 className="mt-2 text-[2.125rem] leading-tight sm:text-[2.75rem]">Entraînez-vous à votre rythme</h1>
      <p className="mt-3 max-w-2xl text-encre-doux">
        Après chaque réponse, vous voyez la correction et son explication. Les questions manquées reviennent dans vos révisions.
      </p>

      {error ? (
        <p role="alert" className="mt-8 rounded-carte border border-brique-200 bg-brique-100 p-5">
          {error}
        </p>
      ) : path ? (
        <>
          {open.length > 1 && (
            <div className="mt-6">
              <p className="text-petit font-bold">Votre démarche :</p>
              <PathSwitcher paths={open} current={path.slug} hrefFor={(slug) => `/entrainement?parcours=${slug}`} />
              <p className="mt-2 text-petit text-encre-doux">
                Vous ne savez pas laquelle choisir ?{' '}
                <Link href="/orientation" className="font-bold text-sapin-700 underline underline-offset-4">
                  Faites le point en une question
                </Link>
              </p>
            </div>
          )}
          <ActivePath
            path={path}
            progress={progress}
            freeLimit={freeLimit}
            freeExams={free?.exams ?? null}
            signedIn={Boolean(me)}
            trialQuestions={free?.anonymousTrialQuestions ?? 10}
          />
        </>
      ) : null}

      {upcoming.length > 0 && (
        <section aria-labelledby="bientot" className="mt-12">
          <h2 id="bientot" className="text-[1.375rem]">
            Bientôt
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {upcoming.map((item) => (
              <li key={item.code} className="rounded-carte border-2 border-dashed border-ligne p-4 text-encre-doux">
                <strong className="block text-encre">{item.title}</strong>
                {item.description} Les questions seront publiées après relecture.
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ActivePath({
  path,
  progress,
  freeLimit,
  freeExams,
  signedIn,
  trialQuestions,
}: {
  path: PathSummary;
  progress: Progress | null;
  freeLimit: number | null;
  freeExams: number | null;
  signedIn: boolean;
  trialQuestions: number;
}) {
  const toReview = progress?.totals.toReview ?? 0;
  const errors = progress?.totals.errors ?? 0;
  const topicProgress = new Map<string, TopicProgress>(progress?.topics.map((topic) => [topic.slug, topic]) ?? []);
  const step = nextStep(progress, `/entrainement/${path.slug}/melange`);

  const modes: { href: string; title: string; detail: string; icon: NavIconName; highlight?: boolean }[] = [
    {
      href: `/entrainement/${path.slug}/revisions`,
      title: 'À revoir',
      detail:
        toReview > 0
          ? `${plural(toReview, 'question')} à revoir maintenant`
          : errors > 0
            ? `Rien d’urgent · ${plural(errors, 'question manquée', 'questions manquées')} reviendront bientôt`
            : 'Rien à revoir pour l’instant',
      icon: 'repeat',
      highlight: toReview > 0,
    },
    {
      href: `/entrainement/${path.slug}/melange`,
      title: 'Série mélangée',
      detail: `${SERIES_SIZE} questions de tous les thèmes · ${estimate(SERIES_SIZE)}`,
      icon: 'mix',
    },
    // « S'entraîner par situations » (audit du 21/11/2026, R10) : seulement si le parcours a des mises en situation.
    ...((path.questionsByType?.ORIGINAL_SITUATION ?? 0) > 0
      ? [
          {
            href: `/entrainement/${path.slug}/situations`,
            title: 'Mises en situation',
            detail: 'De petites scènes de la vie en France : que faire ?',
            icon: 'situation' as const,
          },
        ]
      : []),
    {
      href: `/entrainement/${path.slug}/ecoute`,
      title: 'Réviser en écoutant',
      detail: `Questions et réponses lues à voix haute · 10 questions, environ 10 min${signedIn ? '' : ' · avec un compte gratuit'}`,
      icon: 'listen',
    },
    {
      href: `/examen-blanc?parcours=${path.slug}`,
      title: 'Examen blanc',
      detail: `40 questions en 45 minutes, comme le jour de l’examen${signedIn ? '' : ' · avec un compte gratuit'}`,
      icon: 'exam',
    },
  ];

  return (
    <section aria-labelledby={`parcours-${path.slug}`} className="mt-8">
      <h2 id={`parcours-${path.slug}`} className="sr-only">
        {path.title}
      </h2>

      <div className="flex flex-col items-start gap-4 rounded-carte bg-sapin-900 p-6 text-white shadow-carte sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div>
          <p className="text-petit font-bold uppercase tracking-[0.08em] text-sapin-100">Par où commencer ?</p>
          <p className="mt-1 max-w-xl text-[1.125rem]">{step.text}</p>
        </div>
        <div className="flex flex-none flex-col items-start gap-1.5 sm:items-center">
          <Link href={step.href} className={buttonClasses('accent')}>
            {step.label}
            <ArrowRightIcon className="size-5" />
          </Link>
          <span className="text-petit text-white/85">{step.duration}</span>
        </div>
      </div>

      <div className="mt-4">
        <DailyCard pathSlug={path.slug} toReview={toReview} />
      </div>

      {freeLimit !== null && (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-carte border border-ocre-100 bg-ocre-100/50 px-4 py-3 text-petit">
          <span>
            {signedIn ? null : <>Essayez {trialQuestions} questions sans inscription. </>}
            <strong>{signedIn ? 'Compte gratuit :' : 'Avec un compte gratuit :'}</strong> {freeLimit} questions par thème
            {freeExams ? ` et ${freeExams} examen${freeExams > 1 ? 's' : ''} blanc${freeExams > 1 ? 's' : ''}` : ''}. Le Premium ouvre toutes
            les questions.
          </span>
          {signedIn ? (
            <Link href="/tarifs" className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4">
              Voir le pass Premium
            </Link>
          ) : (
            <Link href="/inscription?suite=/entrainement" className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4">
              Créer mon compte gratuit
            </Link>
          )}
        </p>
      )}

      {/* « Mon chemin » (R13) : une seule colonne, pour que le tracé se lise de haut en bas sur téléphone comme sur ordinateur. */}
      <div className="max-w-3xl">
        <h2 className="mt-10 text-[1.5rem] leading-tight">Les {path.topics.length} thèmes du programme</h2>
        <p className="mt-1 text-encre-doux">Choisissez un thème : une série de {SERIES_SIZE} questions, corrigées une par une.</p>
        <ThemeRoute pathSlug={path.slug} topics={path.topics} progress={topicProgress} freeLimit={freeLimit} />
      </div>

      <h2 className="mt-12 text-[1.5rem] leading-tight">Autres façons de s’entraîner</h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {modes.map((mode) => (
          <li key={mode.href}>
            <Link
              href={mode.href}
              className={`group flex h-full min-h-20 items-center gap-4 rounded-carte border-2 bg-white p-4 transition-colors hover:border-sapin-700 ${
                mode.highlight ? 'border-ocre-500' : 'border-ligne'
              }`}
            >
              <span className={`grid size-11 flex-none place-items-center rounded-full ${mode.highlight ? 'bg-ocre-100 text-ocre-700' : 'bg-sapin-50 text-sapin-700'}`}>
                <NavIcon name={mode.icon} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold group-hover:text-sapin-700">{mode.title}</span>
                <span className={`block text-petit ${mode.highlight ? 'font-bold text-ocre-700' : 'text-encre-doux'}`}>{mode.detail}</span>
              </span>
              <ArrowRightIcon className="size-5 flex-none text-encre-doux transition-transform group-hover:translate-x-0.5 group-hover:text-sapin-700" />
            </Link>
          </li>
        ))}
      </ul>

      <CustomSeries path={path} />
    </section>
  );
}

/** Série personnalisée (E07) : repliée par défaut, un simple formulaire qui fonctionne aussi sans JavaScript. */
function CustomSeries({ path }: { path: PathSummary }) {
  const select = 'mt-1 block min-h-11 w-full rounded-bouton border-2 border-ligne bg-white px-2 text-petit';
  return (
    <details id={`serie-personnalisee-${path.slug}`} className="group mt-6 rounded-carte border border-ligne bg-white shadow-carte">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-4 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="grid size-11 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700">
          <NavIcon name="sliders" className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Régler ma série</span>
          <span className="block text-petit text-encre-doux">Choisir le thème, la difficulté et le nombre de questions</span>
        </span>
        <svg viewBox="0 0 24 24" className="size-5 flex-none text-encre-doux transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </summary>
      <form action={`/entrainement/${path.slug}/melange`} method="get" className="grid gap-3 border-t border-ligne p-4 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
        <label className="text-petit font-bold">
          Thème
          <select name="theme" className={select} defaultValue="">
            <option value="">Tous les thèmes</option>
            {path.topics
              .filter((topic) => topic.questionCount > 0)
              .map((topic) => (
                <option key={topic.slug} value={topic.slug}>
                  {topic.title}
                </option>
              ))}
          </select>
        </label>
        <label className="text-petit font-bold">
          Difficulté
          <select name="difficulte" className={select} defaultValue="">
            <option value="">Toutes</option>
            <option value="1">Facile</option>
            <option value="2">Moyenne</option>
            <option value="3">Difficile</option>
          </select>
        </label>
        <label className="text-petit font-bold">
          Questions
          <select name="questions" className={select} defaultValue="">
            <option value="">Toutes</option>
            <option value="nouvelles">Jamais vues</option>
            <option value="vues">Déjà vues</option>
          </select>
        </label>
        <label className="text-petit font-bold">
          Nombre
          <select name="nombre" className={select} defaultValue="10">
            <option value="10">10 questions · {estimate(10)}</option>
            <option value="20">20 questions · {estimate(20)}</option>
          </select>
        </label>
        <button type="submit" className={buttonClasses('primary', 'min-h-11')}>
          Commencer
        </button>
      </form>
    </details>
  );
}
