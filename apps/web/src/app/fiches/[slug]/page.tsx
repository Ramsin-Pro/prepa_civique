import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FavoriteButton } from '@/components/favorite-button';
import { ArrowRightIcon, SourceIcon } from '@/components/icons';
import { DraftTag } from '@/components/question-ui';
import { Quiz } from '@/components/quiz';
import { SpeakButton } from '@/components/speak-button';
import { WordMatch, type WordEntry } from '@/components/word-match';
import { ApiError, apiGet, getMe, resolvePath } from '@/lib/api';
import type { Sheet } from '@/lib/content';
import { frenchDateFormat } from '@/lib/labels';
import { externalUrl } from '@/lib/navigation';
import { jsonLd, organization, pageMetadata, publicUrl } from '@/lib/seo';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { NavIcon } from '@/components/nav-icons';

export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

// L'exercice des mots associe 4 mots à la fois : en dessous, il n'est pas proposé.
const MIN_WORDS = 4;

const dateFormat = frenchDateFormat({ day: 'numeric', month: 'long', year: 'numeric' });

async function loadSheet(slug: string): Promise<Sheet | null> {
  try {
    return await apiGet<Sheet>(`/api/sheets/${encodeURIComponent(slug)}`, { personal: true });
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const sheet = await loadSheet(slug).catch(() => null);
  if (!sheet) return { title: 'Fiche de révision' };
  return {
    ...pageMetadata({
      title: `${sheet.title} · Fiche de révision`,
      description: sheet.summary,
      path: `/fiches/${sheet.slug}`,
      image: `/fiches/${sheet.slug}/opengraph-image`,
    }),
    ...(sheet.inReview ? { robots: { index: false } } : {}),
  };
}

/** Un mot n'apparaît qu'une fois dans l'exercice, même s'il est à la fois dans la fiche et dans le lexique. */
function uniqueWords(entries: WordEntry[]): WordEntry[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    const key = entry.term.trim().toLowerCase();
    if (!key || !entry.definition.trim() || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Fiche de révision (E12) : l'essentiel en 3 phrases et le résumé, les points clés, puis tout de suite un mini-quiz sur la même notion
// (audit du 21/11/2026, R16) ; ensuite les exemples, le vocabulaire et son exercice, les sources, la date de mise à jour
// et le responsable de la validation.
export default async function SheetPage({ params }: { params: Params }) {
  const { slug } = await params;
  const sheet = await loadSheet(slug);
  if (!sheet) notFound();

  const me = await getMe();
  const path = await resolvePath(me?.path?.slug).catch(() => null);
  // « L'essentiel en 3 phrases » (R16) : en tête de la fiche, et lu en premier par la voix du navigateur.
  const essentials = sheet.essentials ?? [];
  const essentialsTitle = `L’essentiel en ${essentials.length} phrase${essentials.length > 1 ? 's' : ''}`;
  const spoken = [
    sheet.title,
    ...(essentials.length > 0 ? [`${essentialsTitle}.`, ...essentials] : []),
    sheet.summary,
    'Points clés.',
    ...sheet.keyPoints,
    ...(sheet.memoryTip ? ['Retenez.', sheet.memoryTip] : []),
  ].join(' ');
  // Révision à l'écoute (R8) : proposée seulement si le thème de la fiche fait partie du parcours connu.
  const listenPath = path?.topics.some((topic) => topic.slug === sheet.topic.slug) ? path : null;
  // « Les mots du thème » (R15) : le vocabulaire de la fiche d'abord, puis les mots du lexique présents dans la fiche.
  const words = uniqueWords([...sheet.vocabulary, ...(sheet.glossary ?? [])]);

  return (
    <article className="mx-auto max-w-3xl px-4 py-12">
      {!sheet.inReview && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            '@type': 'LearningResource',
            name: sheet.title,
            url: `${publicUrl}/fiches/${sheet.slug}`,
            description: sheet.summary,
            inLanguage: 'fr-FR',
            learningResourceType: 'Fiche de révision',
            educationalLevel: 'Examen civique',
            dateModified: sheet.updatedAt,
            isAccessibleForFree: true,
            publisher: organization,
            citation: sheet.sources.flatMap((source) => externalUrl(source.url) ?? []),
          })}
        />
      )}
      <Breadcrumbs
        items={[
          { name: 'Fiches de révision', href: '/fiches' },
          { name: sheet.title, href: `/fiches/${sheet.slug}` },
        ]}
        structuredData={!sheet.inReview}
      />

      {/* Le thème est déjà dans le fil d'Ariane : pas de sur-titre en double. */}
      {sheet.inReview && (
        <div className="mt-4">
          <DraftTag />
        </div>
      )}
      <h1 className="mt-4 text-[2.125rem] leading-tight sm:text-[2.5rem]">{sheet.title}</h1>
      <div className="mt-4 flex flex-wrap gap-2">
        <SpeakButton text={spoken} src={`/api/speech/sheet/${sheet.slug}`} label="Écouter la fiche" />
        <FavoriteButton endpoint={`/api/sheets/${sheet.slug}/favorite`} initial={sheet.favorite} compact />
      </div>

      {/* R16 : « L'essentiel en 3 phrases », tirées de la fiche, en gros caractères ; le résumé suit en texte courant.
          Une fiche sans ces phrases garde son résumé seul, présenté comme « L'essentiel ». */}
      {essentials.length > 0 ? (
        <>
          <section aria-labelledby="essentiel" className="mt-6 rounded-carte border-l-4 border-sapin-500 bg-sapin-50 px-5 py-5">
            <h2 id="essentiel" className="text-[1.375rem]">
              {essentialsTitle}
            </h2>
            <ol className="mt-4 grid gap-4">
              {essentials.map((sentence, index) => (
                <li key={sentence} className="flex gap-3">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-sapin-700 text-courant leading-none font-bold text-white"
                  >
                    {index + 1}
                  </span>
                  <span className="text-enonce">{sentence}</span>
                </li>
              ))}
            </ol>
          </section>
          {sheet.summary && <p className="mt-5 text-courant leading-relaxed">{sheet.summary}</p>}
        </>
      ) : (
        sheet.summary && (
          <section aria-labelledby="essentiel" className="mt-6 rounded-carte border-l-4 border-sapin-500 bg-sapin-50 px-5 py-4">
            <h2 id="essentiel" className="text-[1.375rem]">
              L’essentiel
            </h2>
            <p className="mt-2 text-[1.1875rem] leading-relaxed">{sheet.summary}</p>
          </section>
        )
      )}

      <section aria-labelledby="points-cles" className="mt-8 rounded-carte border border-ligne bg-white p-6 shadow-carte">
        <h2 id="points-cles" className="text-[1.375rem]">
          Les points clés
        </h2>
        <ul className="mt-4 grid gap-3">
          {sheet.keyPoints.map((point) => (
            <li key={point} className="flex gap-3">
              <span aria-hidden="true" className="mt-2.5 size-2 flex-none rounded-full bg-sapin-500" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* R16 : un seul repère pour mémoriser, court et tiré de la fiche. Facultatif : rien ne s'affiche sans lui. */}
      {sheet.memoryTip && (
        <aside aria-labelledby="retenez" className="mt-6 rounded-carte border-l-4 border-ocre-500 bg-ocre-100 px-5 py-4">
          <h2 id="retenez" className="text-courant font-bold text-ocre-700">
            Retenez
          </h2>
          <p className="mt-1 text-enonce">{sheet.memoryTip}</p>
        </aside>
      )}

      {/* R16 : le mini-quiz juste après les points clés, pour vérifier ce qu'on a retenu avant de lire la suite. */}
      {path && sheet.notion && sheet.questionCount > 0 && (
        <section aria-labelledby="mini-quiz" className="mt-12">
          <h2 id="mini-quiz" className="text-[1.5rem]">
            Avez-vous retenu l’essentiel ?
          </h2>
          <p className="mt-1 text-encre-doux">Quelques questions sur cette notion, corrigées et expliquées une par une.</p>
          <div className="mt-5">
            <Quiz pathSlug={path.slug} mode="topic" topicSlug={sheet.topic.slug} notion={sheet.notion} analyticsMode="sheet" />
          </div>
        </section>
      )}

      {sheet.examples.length > 0 && (
        <section aria-labelledby="exemples" className="mt-8">
          <h2 id="exemples" className="text-[1.375rem]">
            Dans la vie de tous les jours
          </h2>
          <ul className="mt-4 grid gap-3">
            {sheet.examples.map((example) => (
              <li key={example} className="rounded-carte bg-sapin-50 p-4">
                {example}
              </li>
            ))}
          </ul>
        </section>
      )}

      {sheet.vocabulary.length > 0 && (
        <section aria-labelledby="vocabulaire" className="mt-8">
          <h2 id="vocabulaire" className="text-[1.375rem]">
            Les mots à connaître
          </h2>
          <dl className="mt-4 grid gap-3">
            {sheet.vocabulary.map((entry) => (
              <div key={entry.term} className="rounded-carte border border-ligne bg-white p-4">
                <dt className="font-bold first-letter:uppercase">{entry.term}</dt>
                <dd className="mt-1 text-encre-doux">{entry.definition}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* R15 : un exercice de vocabulaire, seulement s'il y a au moins 4 mots à associer. */}
      {words.length >= MIN_WORDS && (
        <div className="mt-8">
          <WordMatch words={words} seed={sheet.slug} />
        </div>
      )}

      <section aria-labelledby="sources" className="mt-8">
        <h2 id="sources" className="text-[1.375rem]">
          Sources
        </h2>
        <ul className="mt-3 grid gap-2 text-petit">
          {sheet.sources.map((source) => (
            <li key={source.url} className="flex items-start gap-2">
              <SourceIcon className="mt-1 size-3.5 flex-none text-encre-doux" />
              {/* Adresse venue du back-office : seulement http ou https, sinon le nom de la source sans lien. */}
              {externalUrl(source.url) ? (
                <a href={externalUrl(source.url)} target="_blank" rel="noopener noreferrer" className="text-sapin-700 underline underline-offset-4">
                  {source.label}
                </a>
              ) : (
                <span>{source.label}</span>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-4 text-petit text-encre-doux">
          Mise à jour le {dateFormat.format(new Date(sheet.updatedAt))}
          {sheet.reviewedAt && sheet.reviewedByName && ` · validée le ${dateFormat.format(new Date(sheet.reviewedAt))} par ${sheet.reviewedByName}`}
        </p>
      </section>

      <nav aria-label="Autres fiches du thème" className="mt-12 grid gap-3 sm:grid-cols-2">
        {sheet.previous ? (
          <Link href={`/fiches/${sheet.previous.slug}`} className="rounded-carte border border-ligne bg-white p-4 hover:border-sapin-500">
            <span className="text-petit text-encre-doux">Fiche précédente</span>
            <span className="mt-1 block font-bold">{sheet.previous.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {sheet.next && (
          <Link href={`/fiches/${sheet.next.slug}`} className="rounded-carte border border-ligne bg-white p-4 text-right hover:border-sapin-500">
            <span className="text-petit text-encre-doux">Fiche suivante</span>
            <span className="mt-1 flex items-center justify-end gap-2 font-bold">
              {sheet.next.title}
              <ArrowRightIcon className="size-5" />
            </span>
          </Link>
        )}
      </nav>

      {listenPath && (
        <p className="mt-8">
          <Link
            href={`/entrainement/${listenPath.slug}/ecoute?theme=${encodeURIComponent(sheet.topic.slug)}`}
            className="inline-flex min-h-11 items-center gap-2 font-bold text-sapin-700 underline underline-offset-4"
          >
            <NavIcon name="listen" className="size-5 flex-none" />
            Réviser ce thème en écoutant
          </Link>
        </p>
      )}
    </article>
  );
}
