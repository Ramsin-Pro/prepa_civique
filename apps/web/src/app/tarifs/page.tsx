import Link from 'next/link';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { buttonClasses } from '@/components/button';
import { FaqAccordion } from '@/components/faq-accordion';
import { FormAlert } from '@/components/form';
import { CheckIcon, GroupIcon } from '@/components/icons';
import { NavIcon, type NavIconName } from '@/components/nav-icons';
import { PassChooser } from '@/components/premium/pass-chooser';
import { ExampleCorrection } from '@/components/premium/example-correction';
import { OfferComparison } from '@/components/premium/offer-comparison';
import { ProposeToAssociation } from '@/components/share/share-actions';
import { apiGet, getMe } from '@/lib/api';
import { daysUntilExam } from '@/lib/exam-countdown';
import { formatPrice } from '@/lib/labels';
import { questionBreakdown } from '@/lib/path-figures';
import { cheapestPlan, featuredPlan } from '@/lib/plans';
import { jsonLd, pageMetadata, publicUrl } from '@/lib/seo';
import { site } from '@/lib/site';
import type { Guarantee, OrganizationOffer, PathSummary, PaymentProvider, Plan } from '@/lib/types';

export const metadata = pageMetadata({
  title: 'Tarifs',
  description:
    'Essayez 40 questions sans inscription, continuez avec un compte gratuit, pass Premium de 1, 3 ou 6 mois payé une seule fois, ou offre de groupe pour les associations dès 6 € par personne. Sans abonnement.',
  path: '/tarifs',
  image: '/tarifs/opengraph-image',
});
export const dynamic = 'force-dynamic';

type FreeTier = { questionsPerTopic: number; exams: number; anonymousTrialQuestions: number };

const features = (free: FreeTier): { label: string; free: string | boolean; premium: string | boolean }[] => [
  { label: 'Questions d’entraînement', free: `${free.questionsPerTopic} questions par thème, réparties entre les notions`, premium: 'Toutes les questions' },
  { label: 'Examens blancs au format officiel', free: `${free.exams} examen${free.exams > 1 ? 's' : ''} blanc${free.exams > 1 ? 's' : ''}`, premium: 'Illimités' },
  { label: 'Corrections expliquées simplement, avec leurs sources', free: true, premium: true },
  { label: 'Révisions espacées et suivi de progression', free: true, premium: true },
  { label: 'Fiches de révision, lexique et lecture audio (voix Rémy)', free: true, premium: true },
];

const groupPoints = [
  'Le Premium complet pour chaque personne',
  'Un lien et une affiche avec QR code pour inviter',
  'Le suivi du groupe, avec l’accord de chacun',
  'Paiement par carte, ou sur facture par virement',
];

// Ce qui rassure avant de payer : dit simplement, sans promesse de réussite. La garantie « satisfait ou remboursé »
// (décision n° 33) remplace « Une question ? On vous répond par email » (audit du 21/11/2026, P0-3) ; le contact reste
// dans la FAQ ci-dessous.
const reassurance = (provider: PaymentProvider, guaranteeDays: number): { text: string; detail?: string; icon: NavIconName }[] => [
  { text: `Satisfait ou remboursé ${guaranteeDays} jours`, detail: 'Sur simple demande depuis votre compte, une fois par personne', icon: 'refund' },
  { text: 'Sans abonnement : un seul paiement', icon: 'price' },
  { text: 'Prolongation gratuite de 30 jours si l’examen est repoussé', icon: 'repeat' },
  ...(provider === 'stripe' ? [{ text: 'Paiement sécurisé par Stripe', icon: 'admin' as const }] : []),
];

/** « 25, 50 ou 100 » */
const sizes = (seats: number[]) => (seats.length > 1 ? `${seats.slice(0, -1).join(', ')} ou ${seats.at(-1)}` : `${seats[0] ?? ''}`);

// Offres (E14) : ce qui est gratuit, ce que le Premium ajoute, l'offre des structures, le prix TTC et la durée,
// sans engagement caché. Les trois offres sont au même niveau : personne n'a à chercher l'offre de groupe.
export default async function PricingPage({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const { paiement } = await searchParams;
  const [me, catalog, organizationOffer, paths] = await Promise.all([
    getMe(),
    apiGet<{ plans: Plan[]; paymentProvider: PaymentProvider; free: FreeTier; guarantee?: { days: number } }>('/api/plans').catch(() => ({
      plans: [] as Plan[],
      paymentProvider: 'none' as const,
      free: { questionsPerTopic: 10, exams: 1, anonymousTrialQuestions: 10 },
      guarantee: { days: 7 },
    })),
    apiGet<OrganizationOffer>('/api/organizations/offer').catch(() => null),
    apiGet<PathSummary[]>('/api/paths').catch(() => [] as PathSummary[]),
  ]);
  // D'où vient le nombre de questions de chaque parcours ouvert (P1-6) : « 221 questions, soit les 191 énoncés… ».
  const breakdowns = paths.flatMap((path) => {
    const text = path.active ? questionBreakdown(path) : null;
    return text ? [{ slug: path.slug, title: path.title, text }] : [];
  });
  const ownBreakdown = breakdowns.find((item) => item.slug === me?.path?.slug) ?? null;
  // Date d'examen saisie (P2-4) : une phrase pour choisir la durée du pass. Rien pour un pass déjà en cours.
  const examDays = me && !me.premium.active ? daysUntilExam(me.examDate) : null;
  const guaranteeDays = catalog.guarantee?.days ?? 7;
  // Un compte déjà remboursé une fois n'a plus la garantie : le formulaire de paiement le dit avant l'achat.
  const guarantee: Guarantee = me
    ? await apiGet<Guarantee>('/api/account/guarantee', { personal: true }).catch(() => ({ days: guaranteeDays, available: true }))
    : { days: guaranteeDays, available: true };
  const packs = organizationOffer?.plans ?? [];
  const perPerson = packs.map((pack) => Math.round(pack.priceCents / pack.seats));
  const cheapestSeat = perPerson.length > 0 ? Math.min(...perPerson) : null;
  const plan = featuredPlan(catalog.plans);
  const cheapest = cheapestPlan(catalog.plans);
  const freeItems = features(catalog.free).map((feature) => (feature.free === true ? feature.label : `${feature.label} : ${feature.free}`));

  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      {plan && catalog.paymentProvider !== 'none' && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={jsonLd({
            '@type': 'Product',
            name: `Pass Premium · ${site.name}`,
            description: 'Toutes les questions de votre parcours et des examens blancs illimités, pour 1, 3 ou 6 mois. Paiement unique, sans abonnement.',
            brand: { '@type': 'Brand', name: site.name },
            offers: catalog.plans.map((offer) => ({
              '@type': 'Offer',
              name: offer.name,
              price: (offer.priceCents / 100).toFixed(2),
              priceCurrency: offer.currency,
              availability: 'https://schema.org/InStock',
              url: `${publicUrl}/tarifs`,
            })),
          })}
        />
      )}
      <Breadcrumbs items={[{ name: 'Tarifs', href: '/tarifs' }]} />
      <h1 className="mt-2 max-w-3xl text-[2.125rem] leading-tight sm:text-[2.75rem]">Commencez gratuitement. Passez au Premium si vous en avez besoin.</h1>
      <p className="mt-3 max-w-2xl text-encre-doux">
        Pas d’abonnement : le pass se paie une seule fois et s’arrête seul. Les associations et les structures ont un tarif de groupe.
        Aucun entraînement ne garantit la réussite à l’examen officiel, mais il vous aide à arriver prêt.
      </p>

      {paiement === 'annule' && (
        <div className="mt-6">
          <FormAlert tone="info">Paiement annulé : vous n’avez pas été débité.</FormAlert>
        </div>
      )}

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        <section
          aria-labelledby="gratuit"
          className={`flex flex-col rounded-carte border border-ligne bg-white p-6 shadow-carte ${me && !me.premium.active ? 'order-2 lg:order-none' : ''}`}
        >
          <h2 id="gratuit" className="text-[1.5rem]">
            Compte gratuit
          </h2>
          <p className="mt-3 font-titre text-[2.75rem] font-semibold leading-none">0 €</p>
          <p className="mt-2 text-petit text-encre-doux">
            Essayez {catalog.free.anonymousTrialQuestions} questions sans inscription, puis continuez avec un compte gratuit · sans limite de
            durée
          </p>
          <ul className="mt-5 grid gap-2.5 text-petit">
            {freeItems.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckIcon className="mt-0.5 size-[18px] flex-none text-sapin-500" />
                {item}
              </li>
            ))}
          </ul>
          <div className="mt-auto pt-6">
            <Link href="/entrainement" className={buttonClasses('secondary', 'w-full')}>
              Commencer gratuitement
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="pass"
          className={`relative flex flex-col rounded-carte border-2 border-sapin-700 bg-white p-6 shadow-carte lg:-my-3 lg:py-9 ${
            me && !me.premium.active ? 'order-1 lg:order-none' : ''
          }`}
        >
          {plan ? (
            <>
              <p className="absolute -top-3.5 left-6 rounded-full bg-sapin-700 px-3 py-1 text-petit font-bold text-white">Pour vous préparer</p>
              <h2 id="pass" className="scroll-mt-28 text-[1.5rem]">
                Pass Premium
              </h2>
              {cheapest && (
                <p className="mt-3">
                  {catalog.plans.length > 1 && <span className="text-petit text-encre-doux">dès </span>}
                  <span className="font-titre text-[2.75rem] font-semibold leading-none">{formatPrice(cheapest.priceCents, cheapest.currency)}</span>
                  <span className="ml-1 text-petit text-encre-doux">TTC</span>
                </p>
              )}
              <p className="mt-2 text-petit text-encre-doux">Paiement unique · sans renouvellement automatique</p>
              <p className="mt-4">Toutes les questions de votre parcours · examens blancs illimités · écoute de chaque question.</p>
              {ownBreakdown && (
                <p className="mt-2 text-petit text-encre-doux">
                  {ownBreakdown.title} : {ownBreakdown.text}.
                </p>
              )}
              <div className="mt-6">
                <PassChooser plans={catalog.plans} me={me} provider={catalog.paymentProvider} guarantee={guarantee} examDays={examDays} />
              </div>
            </>
          ) : (
            <p id="pass">Le Premium n’est pas encore disponible.</p>
          )}
        </section>

        {cheapestSeat !== null && (
          <section aria-labelledby="groupe" className="flex flex-col rounded-carte border-2 border-ocre-500 bg-white p-6 shadow-carte">
            <p className="self-start rounded-full bg-ocre-100 px-2.5 py-0.5 text-petit font-bold text-ocre-700">Pour votre groupe</p>
            <h2 id="groupe" className="mt-3 text-[1.5rem]">
              <GroupIcon className="mr-2 inline size-6 align-[-0.2em] text-ocre-700" />
              Associations et structures
            </h2>
            <p className="mt-3">
              <span className="text-petit text-encre-doux">dès </span>
              <span className="font-titre text-[2.75rem] font-semibold leading-none">{formatPrice(cheapestSeat)}</span>
              <span className="text-petit text-encre-doux"> par personne</span>
            </p>
            <p className="mt-2 text-petit text-encre-doux">
              Packs de {sizes(packs.map((pack) => pack.seats))} places · 6 mois d’accès par personne · paiement unique
            </p>
            <ul className="mt-5 grid gap-2.5 text-petit">
              {groupPoints.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <CheckIcon className="mt-0.5 size-[18px] flex-none text-sapin-500" />
                  {point}
                </li>
              ))}
            </ul>
            <div className="mt-auto grid gap-2 pt-6">
              <Link href="/associations" className={buttonClasses('secondary', 'w-full')}>
                Voir l’offre associations
              </Link>
              <Link href="/associations#demande" className={buttonClasses('quiet', 'justify-center')}>
                Demander un devis ou un essai
              </Link>
            </div>
          </section>
        )}
      </div>

      <ul className="mt-10 grid gap-3 rounded-carte border border-ligne bg-white p-4 text-petit shadow-carte sm:grid-cols-2 lg:grid-cols-4">
        {reassurance(catalog.paymentProvider, guaranteeDays).map((item) => (
          <li key={item.text} className="flex items-center gap-3">
            <span className="grid size-10 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700">
              <NavIcon name={item.icon} className="size-5" />
            </span>
            {item.detail ? (
              <span>
                <strong className="block">{item.text}</strong>
                <span className="text-encre-doux">{item.detail}</span>
              </span>
            ) : (
              item.text
            )}
          </li>
        ))}
      </ul>

      <section aria-labelledby="comparatif" className="mt-12">
        <h2 id="comparatif" className="text-[1.5rem]">
          Gratuit ou Premium : le détail
        </h2>
        <div className="relative mt-4 overflow-x-auto rounded-carte border border-ligne bg-white shadow-carte">
          <table className="w-full text-left">
            <thead className="bg-papier text-petit">
              <tr>
                <th scope="col" className="px-4 py-3 font-bold">
                  Inclus
                </th>
                <th scope="col" className="px-4 py-3 font-bold">
                  Compte gratuit
                </th>
                <th scope="col" className="px-4 py-3 font-bold text-sapin-700">
                  Premium
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ligne">
              {features(catalog.free).map((feature) => (
                <tr key={feature.label} className="align-top">
                  <th scope="row" className="px-4 py-3 font-normal">
                    {feature.label}
                  </th>
                  {[feature.free, feature.premium].map((value, column) => (
                    <td key={column} className="px-4 py-3 text-petit">
                      {value === true ? (
                        <>
                          <CheckIcon className="size-5 text-sapin-700" />
                          <span className="sr-only">Inclus</span>
                        </>
                      ) : (
                        value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-ligne px-4 py-3 text-petit text-encre-doux">
            Essayez {catalog.free.anonymousTrialQuestions} questions sans inscription. Pour continuer, l’offre gratuite demande un compte
            gratuit (une adresse email et un mot de passe) : vos réponses de l’essai sont gardées. Avec l’offre associations, chaque
            personne a le même accès que le Premium, pendant 6 mois.
          </p>
        </div>
      </section>

      <section aria-labelledby="ministere" className="mt-12">
        <h2 id="ministere" className="text-[1.5rem]">
          La liste du ministère donne les questions, pas les réponses
        </h2>
        <p className="mt-2 max-w-2xl text-encre-doux">
          Le ministère publie les énoncés des questions de connaissance. Ici, chaque question a sa bonne réponse, expliquée avec des
          mots simples, et la source qui permet de la vérifier.
        </p>
        <div className="mt-6 grid gap-6 xl:grid-cols-2 xl:items-start">
          <OfferComparison free={catalog.free} />
          <ExampleCorrection />
        </div>
      </section>

      <section aria-labelledby="questions-tarifs" className="mt-12 max-w-3xl">
        <h2 id="questions-tarifs" className="text-[1.5rem]">
          Vos questions
        </h2>
        <div className="mt-4">
          <FaqAccordion
            items={[
              ...(breakdowns.length > 0
                ? [
                    {
                      question: 'Combien de questions y a-t-il ?',
                      answer: (
                        <>
                          <ul className="grid gap-2">
                            {breakdowns.map((item) => (
                              <li key={item.slug}>
                                <strong className="text-encre">{item.title}</strong> : {item.text}.
                              </li>
                            ))}
                          </ul>
                          <p className="mt-3">
                            Le ministère publie les énoncés des questions de connaissance, sans les réponses. Il ne publie pas les mises en
                            situation : celles du site sont rédigées par {site.name} pour s’entraîner. Le pass Premium ouvre toutes les questions de
                            votre parcours.
                          </p>
                        </>
                      ),
                    },
                  ]
                : []),
              {
                question: 'Et si le Premium ne me convient pas ?',
                answer: (
                  <>
                    Vous êtes remboursé sur simple demande pendant {guaranteeDays} jours après le paiement, sans donner de raison. Vous le
                    demandez depuis votre compte, dans « Mes achats », en un geste. Votre accès Premium s’arrête dès la demande, et l’argent
                    revient sur votre moyen de paiement sous quelques jours, selon votre banque. Cette garantie vaut pour les pass de 1, 3 ou 6
                    mois, une seule fois par personne. Elle ne concerne pas les packs de places des associations. Le détail est dans les{' '}
                    <Link href="/cgv" className="text-sapin-700 underline underline-offset-4">
                      conditions générales de vente
                    </Link>
                    .
                  </>
                ),
              },
              {
                question: 'Est-ce un abonnement ?',
                answer: 'Non. Vous payez une fois, l’accès dure 1, 3 ou 6 mois selon le pass choisi, puis s’arrête seul. Rien n’est prélevé ensuite.',
              },
              {
                question: 'Et si mon examen est repoussé ?',
                answer: 'Depuis votre compte, vous pouvez prolonger gratuitement votre pass de 30 jours, une fois. Rien n’est prélevé.',
              },
              {
                question: 'Mon association peut-elle payer pour moi ?',
                answer: (
                  <>
                    Oui. Une association, un centre social ou un organisme de formation peut vous offrir une place : il vous donne un lien ou
                    un code, et vous activez votre accès depuis la page{' '}
                    <Link href="/rejoindre" className="text-sapin-700 underline underline-offset-4">
                      J’ai un code de ma structure
                    </Link>
                    .
                    <ProposeToAssociation className="mt-3" />
                  </>
                ),
              },
              {
                question: 'Qui est derrière ce site ?',
                answer: (
                  <>
                    Le site est édité par Ramsin, une entreprise installée à Fresnes (Val-de-Marne). Voyez la page{' '}
                    <Link href="/qui-sommes-nous" className="text-sapin-700 underline underline-offset-4">
                      Qui sommes-nous
                    </Link>{' '}
                    et les{' '}
                    <Link href="/mentions-legales" className="text-sapin-700 underline underline-offset-4">
                      mentions légales
                    </Link>
                    . Vous pouvez nous écrire à tout moment depuis la page contact.
                  </>
                ),
              },
              {
                question: 'Le site est-il officiel ?',
                answer:
                  'Non. C’est une plateforme indépendante, sans lien avec l’administration. Personne ne peut vous vendre l’attestation : il faut réussir l’examen officiel.',
              },
              {
                question: 'Et si j’ai un problème ?',
                answer: (
                  <>
                    Écrivez-nous depuis la{' '}
                    <Link href="/contact" className="text-sapin-700 underline underline-offset-4">
                      page contact
                    </Link>
                    . Les conditions de remboursement sont dans les{' '}
                    <Link href="/cgv" className="text-sapin-700 underline underline-offset-4">
                      conditions générales de vente
                    </Link>
                    .
                  </>
                ),
              },
            ]}
          />
        </div>
      </section>
    </div>
  );
}
