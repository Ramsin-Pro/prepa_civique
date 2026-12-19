import Link from 'next/link';
import type { ReactNode } from 'react';
import { AccountWall } from '@/components/account-wall';
import { buttonClasses } from '@/components/button';
import { CheckIcon, SourceIcon } from '@/components/icons';
import { ExamModeChoice } from '@/components/exam-mode-choice';
import { OfferLink } from '@/components/premium/offer-link';
import { PathSwitcher } from '@/components/path-switcher';
import { ApiError, apiGet, choosePath, getFreeOffer, getTrial } from '@/lib/api';
import { SERVICE_UNAVAILABLE } from '@/lib/errors';
import { CUSTOM_MODE_LABEL } from '@/lib/exam-modes';
import { frenchDateFormat } from '@/lib/labels';
import { pageMetadata } from '@/lib/seo';
import type { AnonymousTrial, ExamHistory, ExamTemplateSummary, FreeOffer, PathSummary } from '@/lib/types';
import { Breadcrumbs } from '@/components/breadcrumbs';

export const metadata = pageMetadata({
  title: 'Examen blanc',
  description:
    'Un examen blanc de l’examen civique dans les conditions réelles : 40 questions en 45 minutes, autant de questions par thème que le jour de l’examen, puis une correction détaillée.',
  path: '/examen-blanc',
});
export const dynamic = 'force-dynamic';

const rules = [
  'Une seule bonne réponse par question. Vous pouvez changer d’avis tant que l’examen n’est pas terminé.',
  'Vos réponses sont enregistrées au fur et à mesure : une coupure ne fait rien perdre.',
  'Vous pouvez passer d’une question à l’autre librement, et marquer une question pour y revenir.',
  'Dans le mode « Comme le jour de l’examen », il n’y a pas d’aide : ni correction, ni lecture audio, ni lexique. La correction complète s’affiche à la fin.',
  'L’examen personnalisé permet de choisir plus de temps, la lecture à voix haute et un texte plus grand. Son résultat n’est pas comparé au seuil : ce ne sont pas les conditions de l’examen.',
  'Le mode est choisi avant de commencer : il ne change plus pendant l’examen.',
  'Quand le temps est écoulé, l’examen se termine tout seul.',
];

const dateFormat = frenchDateFormat({ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const dayFormat = frenchDateFormat({ weekday: 'long', day: 'numeric', month: 'long' });

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

// Écran de préparation de l'examen blanc (E10). Le choix du mode et le bouton de départ sont en haut : sur un téléphone,
// on les voit sans défiler, le mode « comme le jour de l'examen » coché par défaut (décision n° 34). Les consignes, la
// répartition et le texte officiel sont repliés dessous (R6).
export default async function ExamPreparationPage({ searchParams }: { searchParams: Promise<{ parcours?: string }> }) {
  const { parcours } = await searchParams;

  let template: ExamTemplateSummary | null = null;
  let history: ExamHistory = { active: null, finished: [] };
  let open: PathSummary[] = [];
  let free: FreeOffer | null = null;
  let trial: AnonymousTrial | null = null;
  let error: string | null = null;
  try {
    const chosen = await choosePath(parcours);
    open = chosen.open;
    const path = chosen.path;
    if (path) {
      [template, history, free, trial] = await Promise.all([
        apiGet<ExamTemplateSummary>(`/api/exams/template?path=${path.slug}`, { personal: true }),
        apiGet<ExamHistory>(`/api/exams?path=${path.slug}`, { personal: true }),
        getFreeOffer(),
        getTrial(path.slug),
      ]);
    }
  } catch (caught) {
    error = caught instanceof ApiError ? caught.message : SERVICE_UNAVAILABLE;
  }

  const minutes = template ? Math.round(template.durationSeconds / 60) : 0;
  const freeLeft = template?.access.freeExamsLeft ?? null;

  return (
    <div className="mx-auto max-w-4xl px-4 py-5 sm:py-12">
      <Breadcrumbs items={[{ name: 'Examen blanc', href: '/examen-blanc' }]} />
      <h1 className="mt-2 text-[1.75rem] leading-tight sm:text-[2.75rem]">Entraînez-vous dans les conditions de l’examen</h1>

      {error || !template ? (
        <p role="alert" className="mt-8 rounded-carte border border-brique-200 bg-brique-100 p-5">
          {error ?? 'Aucun examen blanc n’est disponible pour le moment.'}
        </p>
      ) : (
        <>
          {/* Valeurs tirées du modèle d'examen du parcours, jamais écrites en dur. */}
          <p className="mt-2 font-bold tabular-nums">
            {plural(template.questionCount, 'question')} · {minutes} minutes · {template.passThreshold} bonnes réponses pour
            atteindre le seuil
          </p>
          <p className="mt-1 text-petit text-encre-doux">Parcours : {template.path.title}</p>

          <div className="mt-4">
            {history.active ? (
              <div className="grid gap-3">
                {history.active.timing === 'untimed' ? (
                  <p>
                    Vous avez un examen personnalisé en cours, sans limite de temps. Vous pouvez le reprendre jusqu’au{' '}
                    {dayFormat.format(new Date(history.active.expiresAt))}.
                  </p>
                ) : (
                  <p>
                    Vous avez un {history.active.mode === 'custom' ? 'examen personnalisé' : 'examen blanc'} en cours. Le chronomètre continue de
                    tourner.
                  </p>
                )}
                <Link href={`/examen-blanc/${history.active.id}`} className={buttonClasses('primary', 'w-full sm:w-auto sm:justify-self-start')}>
                  Reprendre l’examen en cours
                </Link>
              </div>
            ) : template.available && template.access.accountRequired ? (
              // Sans compte : l'invitation à créer un compte gratuit remplace « Commencer », avant le chronomètre.
              <div className="grid gap-3">
                <AccountWall
                  reason="exam"
                  trialQuestions={free?.anonymousTrialQuestions ?? 10}
                  freeQuestionsPerTopic={free?.questionsPerTopic ?? 10}
                  freeExams={template.access.freeExams}
                  returnTo={`/examen-blanc?parcours=${template.path.slug}`}
                />
                {trial && trial.remaining > 0 && (
                  <p className="text-petit text-encre-doux">
                    Pas encore décidé ?{' '}
                    <Link href={`/entrainement/${template.path.slug}/melange`} className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4">
                      Essayez {trial.remaining} {trial.remaining > 1 ? 'questions' : 'question'} sans inscription
                    </Link>
                  </p>
                )}
              </div>
            ) : template.available && freeLeft === 0 ? (
              <div className="grid gap-3 rounded-carte bg-sapin-50 p-5">
                <p className="font-bold">Vous avez utilisé l’examen blanc de l’offre gratuite.</p>
                <p>Le Premium ouvre des examens blancs illimités, tirés à chaque fois parmi toutes les questions.</p>
                <OfferLink place="examen-blanc" path={template.path.slug} className={buttonClasses('primary', 'w-full sm:w-auto sm:justify-self-start')}>
                  Voir le pass Premium
                </OfferLink>
              </div>
            ) : template.available ? (
              <div className="grid gap-3">
                <ExamModeChoice
                  pathSlug={template.path.slug}
                  questionCount={template.questionCount}
                  durationSeconds={template.durationSeconds}
                  extendedDurationSeconds={template.extendedDurationSeconds}
                  untimedDays={template.untimedDays}
                  freeLeft={freeLeft}
                />
                {history.finished.length === 0 && (
                  <p className="mt-1 rounded-r-lg border-l-4 border-sapin-500 bg-sapin-50 px-4 py-2.5 sm:justify-self-start">
                    Premier essai ? Il sert à savoir où vous en êtes.
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-carte bg-sapin-50 p-5">
                Il n’y a pas encore assez de questions publiées pour un examen blanc complet. Entraînez-vous par thème en attendant.
              </p>
            )}
          </div>

          {/* Le choix du parcours reste sous le bouton : la ligne « Parcours : … » dit déjà lequel est choisi. */}
          {open.length > 1 && <p className="mt-6 -mb-2 text-petit font-bold">Changer de parcours :</p>}
          <PathSwitcher paths={open} current={template.path.slug} hrefFor={(slug) => `/examen-blanc?parcours=${slug}`} />

          <p className="mt-6 rounded-r-lg border-l-4 border-ocre-500 bg-ocre-100 px-4 py-3 text-petit">
            C’est un entraînement : son résultat n’a aucune valeur officielle. Seul l’examen officiel donne l’attestation.
          </p>

          <div className="mt-6 grid gap-3">
            <Folded title="Les consignes">
              <ul className="grid gap-3">
                {rules.map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <CheckIcon className="mt-1 size-[18px] flex-none text-sapin-500" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </Folded>

            <Folded title="La répartition par thème">
              <p className="text-petit text-encre-doux">
                {template.knowledgeCount} questions de connaissance et {template.situationCount} mises en situation, réparties comme à
                l’examen :
              </p>
              <table className="mt-3 w-full text-petit">
                <thead className="sr-only">
                  <tr>
                    <th>Thème</th>
                    <th>Nombre de questions</th>
                  </tr>
                </thead>
                <tbody>
                  {template.composition.map((row) => (
                    <tr key={row.topic.slug} className="border-t border-ligne first:border-t-0">
                      <td className="py-2 pr-3">{row.topic.title}</td>
                      <td className="py-2 text-right tabular-nums">
                        <strong>{row.knowledge + row.situation}</strong>
                        {row.situation > 0 && <span className="block text-encre-doux">dont {row.situation} mises en situation</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Folded>

            {template.regulatoryRef && (
              <Folded title="Le texte officiel">
                <p className="flex items-start gap-2 text-petit text-encre-doux">
                  <SourceIcon className="mt-1 size-4 flex-none" />
                  <span>{template.regulatoryRef}</span>
                </p>
              </Folded>
            )}
          </div>

          {history.finished.length > 0 && (
            <section aria-labelledby="historique" className="mt-10">
              <h2 id="historique" className="text-[1.375rem]">
                Vos derniers examens blancs
              </h2>
              <ul className="mt-4 grid gap-2">
                {history.finished.map((exam) => (
                  <li key={exam.id}>
                    <Link
                      href={`/examen-blanc/${exam.id}`}
                      className="flex min-h-12 flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ligne bg-white px-4 py-3 hover:border-sapin-700"
                    >
                      <span className="text-encre-doux">{dateFormat.format(new Date(exam.endedAt))}</span>
                      <span className="flex items-center gap-3">
                        <strong className="tabular-nums">
                          {exam.score} / {exam.total}
                        </strong>
                        {/* Examen personnalisé : pas de verdict sur le seuil, seulement son nom. */}
                        {exam.mode === 'custom' ? (
                          <span className="rounded-full border border-ligne bg-papier px-2.5 py-0.5 text-petit font-bold text-encre-doux">
                            {CUSTOM_MODE_LABEL}
                          </span>
                        ) : (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-petit font-bold ${
                              exam.thresholdReached ? 'bg-sapin-50 text-sapin-700' : 'bg-ocre-100 text-ocre-700'
                            }`}
                          >
                            {exam.thresholdReached ? 'Seuil atteint' : 'Seuil pas encore atteint'}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Bloc replié : élément natif <details>, utilisable sans JavaScript, au clavier et avec un lecteur d'écran. */
function Folded({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-carte border border-ligne bg-white px-5 open:shadow-carte">
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-bold [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700 transition-transform group-open:rotate-45">
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
      </summary>
      <div className="pb-5">{children}</div>
    </details>
  );
}
