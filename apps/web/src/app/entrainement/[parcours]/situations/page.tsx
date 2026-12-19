import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Quiz } from '@/components/quiz';
import { TrainingHeader } from '@/components/training-header';
import { ApiError, apiGet } from '@/lib/api';
import { pageMetadata } from '@/lib/seo';
import { site } from '@/lib/site';
import type { PathSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ parcours: string }> }): Promise<Metadata> {
  const { parcours } = await params;
  return pageMetadata({
    title: 'Mises en situation',
    description: `De petites scènes de la vie en France, à l’école, à la mairie ou au travail : que faire ? Des mises en situation rédigées par ${site.name} pour s’entraîner à l’examen civique, corrigées et expliquées.`,
    path: `/entrainement/${parcours}/situations`,
  });
}

// « S'entraîner par situations » (audit du 21/11/2026, R10) : une série qui ne contient que des mises en situation
// (ORIGINAL_SITUATION). Le lieu et « La situation / La question » s'affichent dans le quiz. L'offre gratuite et l'essai
// sans compte s'appliquent comme pour toute série : le filtre est fait par l'API (type=situation).
export default async function SituationsPage({ params }: { params: Promise<{ parcours: string }> }) {
  const { parcours } = await params;
  const path = await apiGet<PathSummary>(`/api/paths/${encodeURIComponent(parcours)}`).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  });
  if (!path?.active) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:pt-4">
      {/* Une ligne seulement, pour que la scène tienne dans l'écran ; elle rappelle que ces scènes ne sont pas celles de l'examen. */}
      <TrainingHeader pathTitle={path.title} pathSlug={path.slug} title="Mises en situation" href={`/entrainement/${path.slug}/situations`}>
        Des scènes rédigées par {site.name} pour s’entraîner : celles de l’examen officiel ne sont pas publiques.
      </TrainingHeader>
      <div className="sm:mt-2">
        <Quiz pathSlug={path.slug} mode="mixed" questionType="situation" analyticsMode="situations" />
      </div>
    </div>
  );
}
