import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Quiz } from '@/components/quiz';
import { TrainingHeader } from '@/components/training-header';
import { ApiError, apiGet } from '@/lib/api';
import { pageMetadata } from '@/lib/seo';
import type { PathSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';
export async function generateMetadata({ params }: { params: Promise<{ parcours: string }> }) {
  const { parcours } = await params;
  return pageMetadata({
    title: 'Série mélangée',
    description: 'Des questions de tous les thèmes de l’examen civique, corrigées et expliquées une par une, en commençant par celles à apprendre.',
    path: `/entrainement/${parcours}/melange`,
  });
}

type Filters = { theme?: string; difficulte?: string; questions?: string; nombre?: string; ids?: string };

const DIFFICULTY_LABELS: Record<string, string> = { '1': 'faciles', '2': 'de difficulté moyenne', '3': 'difficiles' };

// Questions de tous les thèmes (E07, « questions aléatoires »), en commençant par celles qui restent à apprendre.
// Avec des filtres, c'est une série personnalisée : un thème, une difficulté, des questions jamais vues ou déjà vues.
// Avec `ids` (fin de la révision à l'écoute), les questions précises à refaire, avec les mêmes droits que d'habitude.
export default async function MixedSeriesPage({ params, searchParams }: { params: Promise<{ parcours: string }>; searchParams: Promise<Filters> }) {
  const [{ parcours }, filters] = await Promise.all([params, searchParams]);
  const path = await apiGet<PathSummary>(`/api/paths/${encodeURIComponent(parcours)}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
  if (!path?.active) notFound();

  const topic = path.topics.find((candidate) => candidate.slug === filters.theme);
  const difficulty = filters.difficulte && DIFFICULTY_LABELS[filters.difficulte] ? Number(filters.difficulte) : undefined;
  const seen = filters.questions === 'nouvelles' ? 'new' : filters.questions === 'vues' ? 'seen' : undefined;
  const size = filters.nombre === '20' ? 20 : 10;
  const custom = Boolean(topic || difficulty || seen || size !== 10);
  // Au plus 40 questions, désignées par leur numéro : une liste mal formée est ignorée.
  const ids = typeof filters.ids === 'string' && /^\d{1,9}(,\d{1,9}){0,39}$/.test(filters.ids) ? [...new Set(filters.ids.split(',').map(Number))] : null;

  if (ids) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-10 sm:pt-4">
        <TrainingHeader pathTitle={path.title} pathSlug={path.slug} title="Questions à refaire" href={`/entrainement/${path.slug}/melange?ids=${ids.join(',')}`}>
          {ids.length > 1 ? `Les ${ids.length} questions que vous ne saviez pas, corrigées une par une.` : 'La question que vous ne saviez pas, corrigée.'}
        </TrainingHeader>
        <div className="sm:mt-2">
          <Quiz pathSlug={path.slug} mode="mixed" ids={ids} size={ids.length} />
        </div>
      </div>
    );
  }

  const description = [
    `Jusqu’à ${size} questions`,
    topic ? `du thème « ${topic.title} »` : 'de tous les thèmes',
    difficulty ? DIFFICULTY_LABELS[String(difficulty)] : null,
    seen === 'new' ? 'que vous n’avez jamais vues' : seen === 'seen' ? 'que vous avez déjà travaillées' : null,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:pt-4">
      {/* Série mélangée : le titre suffit, la question doit tenir dans l'écran. Série personnalisée : on rappelle les filtres. */}
      <TrainingHeader pathTitle={path.title} pathSlug={path.slug} title={custom ? 'Série personnalisée' : 'Série mélangée'} href={`/entrainement/${path.slug}/melange`}>
        {custom && (
          <>
            {description}.{' '}
            <Link href={`/entrainement#serie-personnalisee-${path.slug}`} className="font-bold text-sapin-700 underline underline-offset-4">
              Changer les filtres
            </Link>
          </>
        )}
      </TrainingHeader>
      <div className="sm:mt-2">
        <Quiz pathSlug={path.slug} mode="mixed" topicSlug={topic?.slug} difficulty={difficulty} seen={seen} size={size} />
      </div>
    </div>
  );
}
