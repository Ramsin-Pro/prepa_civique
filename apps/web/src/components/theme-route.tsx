import Link from 'next/link';
import { ArrowRightIcon } from '@/components/icons';
import type { TopicProgress, TopicSummary } from '@/lib/types';

/** Un jalon par tranche de 10 questions, comme la barre de progression d'une série. */
const MILESTONE_SIZE = 10;

type Milestone = 'empty' | 'started' | 'succeeded' | 'retained';

/**
 * État des jalons d'un thème. Les compteurs sont des totaux : on remplit les jalons dans l'ordre, une tranche est
 * « réussie » quand le nombre de questions réussies couvre toute la tranche, « retenue » quand les questions retenues
 * la couvrent. La tranche en cours est marquée comme commencée.
 */
export function milestones(total: number, succeeded: number, retained: number): Milestone[] {
  const count = Math.ceil(total / MILESTONE_SIZE);
  return Array.from({ length: count }, (_, index) => {
    const start = index * MILESTONE_SIZE;
    const end = Math.min(start + MILESTONE_SIZE, total);
    if (retained >= end) return 'retained';
    if (succeeded >= end) return 'succeeded';
    if (succeeded > start) return 'started';
    return 'empty';
  });
}

/**
 * « Mon chemin » (audit du 21/11/2026, R13) : les thèmes du programme sur un tracé vertical, comme le logo.
 * Chaque thème est une station, avec un jalon par tranche de 10 questions. Rien n'est verrouillé : chaque thème
 * s'ouvre à tout moment. Les jalons sont décoratifs ; une phrase dit la même chose en toutes lettres.
 */
export function ThemeRoute({
  pathSlug,
  topics,
  progress,
  freeLimit,
}: {
  pathSlug: string;
  topics: TopicSummary[];
  progress: Map<string, TopicProgress>;
  freeLimit: number | null;
}) {
  return (
    <>
      <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-petit text-encre-doux">
        <span>Un rond pour 10 questions :</span>
        <span className="inline-flex items-center gap-1.5">
          <MilestoneDot state="succeeded" />
          réussies
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MilestoneDot state="retained" />
          retenues
        </span>
      </p>
      <ol className="mt-5 grid">
        {topics.map((topic, index) => {
          const last = index === topics.length - 1;
          const own = progress.get(topic.slug);
          return (
            <li key={topic.slug} className="relative grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-4 pb-4 last:pb-0">
              {/* Le tracé : une bande claire et des points, comme l'illustration d'accueil. Il relie la station suivante. */}
              {!last && (
                <span aria-hidden="true" className="absolute -bottom-4 left-[1.375rem] top-12 w-2.5 -translate-x-1/2 rounded-full bg-sapin-50">
                  <span className="absolute inset-0 bg-[radial-gradient(circle,var(--color-sapin-500)_1.5px,transparent_2px)] bg-[length:10px_10px] bg-center bg-repeat-y" />
                </span>
              )}
              <TopicNumber value={index + 1} muted={topic.questionCount === 0} />
              {topic.questionCount === 0 ? (
                <div className="flex min-h-20 flex-col justify-center rounded-carte border-2 border-dashed border-ligne px-4 py-3 text-encre-doux">
                  <span className="font-bold leading-snug">{topic.title}</span>
                  <span className="text-petit">Questions en préparation</span>
                </div>
              ) : (
                <Station pathSlug={pathSlug} topic={topic} own={own} freeLimit={freeLimit} />
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

function Station({
  pathSlug,
  topic,
  own,
  freeLimit,
}: {
  pathSlug: string;
  topic: TopicSummary;
  own: TopicProgress | undefined;
  freeLimit: number | null;
}) {
  const retained = own?.mastered ?? 0;
  const succeeded = Math.max(own?.known ?? 0, retained);
  const states = milestones(topic.questionCount, succeeded, retained);
  const summary =
    (own?.seen ?? 0) === 0
      ? `Pas encore commencé · ${topic.questionCount} questions`
      : `${succeeded} réussie${succeeded > 1 ? 's' : ''}, ${retained} retenue${retained > 1 ? 's' : ''} sur ${topic.questionCount}`;

  return (
    // Toute la carte est cliquable (lien étiré), mais le texte du lien reste exactement le nom du thème.
    <div className="group relative flex items-center gap-3 rounded-carte border-2 border-ligne bg-white px-4 py-4 shadow-carte transition-colors focus-within:border-sapin-700 hover:border-sapin-700">
      <div className="grid min-w-0 flex-1 gap-2.5">
        <Link
          href={`/entrainement/${pathSlug}/${topic.slug}`}
          className="font-bold leading-snug after:absolute after:inset-0 after:rounded-carte after:content-[''] group-hover:text-sapin-700"
        >
          {topic.title}
        </Link>
        <span aria-hidden="true" className="relative flex w-fit flex-wrap items-center gap-2">
          {states.map((state, index) => (
            <MilestoneDot key={index} state={state} />
          ))}
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-petit text-encre-doux">
          <span className="tabular-nums">{summary}</span>
          {own && own.toReview > 0 && (
            <span className="rounded-full bg-ocre-100 px-2 py-0.5 text-petit font-bold text-ocre-700">{own.toReview} à revoir</span>
          )}
          {freeLimit !== null && topic.questionCount > freeLimit && <span>{freeLimit} gratuites</span>}
        </span>
      </div>
      <ArrowRightIcon className="size-6 flex-none text-sapin-700 transition-transform group-hover:translate-x-0.5" />
    </div>
  );
}

/** Un jalon de 20 px : plein en vert avec ✓ quand la tranche est réussie, cerclé d'ocre quand elle est retenue. */
function MilestoneDot({ state }: { state: Milestone }) {
  const tone = {
    empty: 'border-2 border-trace bg-white',
    started: 'border-2 border-sapin-500 bg-sapin-100',
    succeeded: 'border-2 border-sapin-500 bg-sapin-500 text-white',
    retained: 'border-[3px] border-ocre-500 bg-sapin-500 text-white',
  }[state];
  return (
    <span aria-hidden="true" className={`grid size-5 flex-none place-items-center rounded-full ${tone}`}>
      {(state === 'succeeded' || state === 'retained') && (
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M2.5 6.2l2.3 2.3L9.5 3.5" />
        </svg>
      )}
    </span>
  );
}

/** La station : le numéro du thème dans un cercle, posé sur le tracé (fond blanc pour masquer la ligne). */
function TopicNumber({ value, muted = false }: { value: number; muted?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`relative z-10 mt-3 grid size-11 flex-none place-items-center rounded-full border-[3px] bg-white font-titre text-lg font-semibold ${
        muted ? 'border-ligne text-encre-doux' : 'border-sapin-500 text-sapin-700'
      }`}
    >
      {value}
    </span>
  );
}
