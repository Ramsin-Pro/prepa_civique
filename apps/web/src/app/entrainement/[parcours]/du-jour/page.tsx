import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Quiz } from '@/components/quiz';
import { TrainingHeader } from '@/components/training-header';
import { ApiError, apiGet } from '@/lib/api';
import type { PathSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Les 5 questions du jour', robots: { index: false } };

// « Les 5 questions du jour » (audit du 21/11/2026, R7) : d'abord celles à revoir, puis des nouvelles, dans l'ordre
// de la série mélangée. Trois minutes, sans chronomètre, sans compteur de jours d'affilée.
export default async function DailyPage({ params }: { params: Promise<{ parcours: string }> }) {
  const { parcours } = await params;
  const path = await apiGet<PathSummary>(`/api/paths/${encodeURIComponent(parcours)}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
  if (!path?.active) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:pt-4">
      <TrainingHeader pathTitle={path.title} pathSlug={path.slug} title="Les 5 questions du jour" href={`/entrainement/${path.slug}/du-jour`} />
      <div className="sm:mt-2">
        <Quiz pathSlug={path.slug} mode="mixed" size={5} analyticsMode="daily" daily />
      </div>
    </div>
  );
}
