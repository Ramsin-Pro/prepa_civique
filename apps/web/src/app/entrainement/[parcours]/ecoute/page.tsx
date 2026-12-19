import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AccountWall } from '@/components/account-wall';
import { ListenSession } from '@/components/listen-session';
import { TrainingHeader } from '@/components/training-header';
import { ApiError, apiGet, getFreeOffer, getMe, getTrial } from '@/lib/api';
import type { PathSummary } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Réviser en écoutant', robots: { index: false } };

// Révision à l'écoute (R8 de l'audit UX) : questions et réponses lues à voix haute, sur un thème (?theme=slug)
// ou sur tous les thèmes du parcours. Seulement les questions ouvertes à la personne : aucun verrou de plus.
// Réservée aux comptes (elle donne les réponses sans répondre) : sans compte, l'invitation à créer un compte gratuit.
export default async function ListenPage({
  params,
  searchParams,
}: {
  params: Promise<{ parcours: string }>;
  searchParams: Promise<{ theme?: string | string[] }>;
}) {
  const [{ parcours }, { theme }] = await Promise.all([params, searchParams]);
  const [path, me] = await Promise.all([
    apiGet<PathSummary>(`/api/paths/${encodeURIComponent(parcours)}`).catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
    getMe(),
  ]);
  if (!path?.active) notFound();
  // Un thème inconnu du parcours est ignoré : l'écoute porte alors sur tous les thèmes.
  const found = typeof theme === 'string' ? path.topics.find((topic) => topic.slug === theme) : undefined;
  const topic = found ? { slug: found.slug, title: found.title } : null;

  return (
    <div className="mx-auto max-w-3xl px-4 pb-10 sm:pt-4">
      <TrainingHeader pathTitle={path.title} pathSlug={path.slug} title="Réviser en écoutant" href={`/entrainement/${path.slug}/ecoute`} />
      <div className="mt-1 sm:mt-2">
        {me ? <ListenSession key={topic?.slug ?? ''} pathSlug={path.slug} topic={topic} /> : <VisitorWall pathSlug={path.slug} topicSlug={topic?.slug ?? null} />}
      </div>
    </div>
  );
}

/** Visiteur sans compte : l'invitation remplace l'écoute, avec l'essai de questions corrigées comme autre choix. */
async function VisitorWall({ pathSlug, topicSlug }: { pathSlug: string; topicSlug: string | null }) {
  const [free, trial] = await Promise.all([getFreeOffer(), getTrial(pathSlug)]);
  const trialHref = topicSlug ? `/entrainement/${pathSlug}/${topicSlug}` : `/entrainement/${pathSlug}/melange`;
  return (
    <div className="grid gap-3">
      <AccountWall
        reason="listen"
        trialQuestions={free?.anonymousTrialQuestions ?? 10}
        freeQuestionsPerTopic={free?.questionsPerTopic ?? 10}
        freeExams={free?.exams ?? 1}
        returnTo={`/entrainement/${pathSlug}/ecoute${topicSlug ? `?theme=${encodeURIComponent(topicSlug)}` : ''}`}
      />
      {trial && trial.remaining > 0 && (
        <p className="px-1 text-petit text-encre-doux">
          Pas encore décidé ?{' '}
          <Link href={trialHref} className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4">
            Essayez {trial.remaining} {trial.remaining > 1 ? 'questions' : 'question'} sans inscription
          </Link>
        </p>
      )}
    </div>
  );
}
