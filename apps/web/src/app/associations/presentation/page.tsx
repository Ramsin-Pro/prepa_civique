import type { ReactNode } from 'react';
import { PrintButton } from '@/components/account/print-button';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { CheckIcon } from '@/components/icons';
import { apiGet } from '@/lib/api';
import { formatPrice } from '@/lib/labels';
import { featuredPlan, planMonths } from '@/lib/plans';
import { pageMetadata, publicUrl } from '@/lib/seo';
import { seller, site } from '@/lib/site';
import type { OrganizationOffer, Plan } from '@/lib/types';
import { LARGE_ORDER, contactMailto, organizationContact } from '../offre';

export const metadata = pageMetadata({
  title: 'Présentation à imprimer pour les structures',
  description: `Une page A4 à imprimer ou à joindre à un email pour présenter ${site.name} au bureau de votre association : ce que reçoit chaque personne, les prix des packs, ce que voit la structure et qui contacter.`,
  path: '/associations/presentation',
  image: '/associations/opengraph-image',
});
export const dynamic = 'force-dynamic';

/*
  Présentation de l'offre associations pour le bureau d'une structure (audit du 21/11/2026, P1-4) : une seule page A4,
  sobre, lisible même imprimée en noir et blanc. Les prix viennent de l'API, comme sur la page Associations, jamais
  écrits ici.

  À l'impression, seul le contenu de la page reste : l'en-tête, le bandeau du compte et le pied de page du site sont
  masqués par la règle ci-dessous, limitée à cette page par :has(#presentation-structures). La barre de navigation du
  bas porte déjà la classe print:hidden. Le body perd aussi la marge réservée à cette barre, qui sinon s'ajoute en bas
  de la feuille et peut pousser la fin sur une deuxième page.
*/
const PRINT_STYLE = `
@page { size: A4; margin: 10mm; }
@media print {
  body:has(#presentation-structures) > :not(main) { display: none !important; }
  body:has(#presentation-structures) { padding-bottom: 0 !important; background: #fff; }
}
`;

const ID = 'presentation-structures';

/** « 180 jours » devient « 6 mois », « 365 jours » devient « 12 mois ». */
const months = (days: number) => Math.max(1, Math.round(days / 30));

export default async function OrganizationLeafletPage() {
  const [offer, individual] = await Promise.all([
    apiGet<OrganizationOffer>('/api/organizations/offer').catch(() => null),
    apiGet<{ plans: Plan[] }>('/api/plans').catch(() => null),
  ]);
  const plans = offer?.plans ?? [];
  const pass = individual ? featuredPlan(individual.plans) : undefined;
  const seatMonths = plans[0] ? months(plans[0].durationDays) : null;
  const activationMonths = plans[0]?.activationDays ? months(plans[0].activationDays) : null;
  const cardPayment = offer !== null && offer.paymentProvider !== 'none';
  const host = publicUrl.replace(/^https?:\/\//, '');
  const today = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' }).format(new Date());

  return (
    <div id={ID} className="mx-auto max-w-3xl px-4 py-10 print:max-w-none print:p-0">
      <style>{PRINT_STYLE}</style>

      {/* À l'écran seulement : le chemin, ce que fait la page et le bouton d'impression. */}
      <div className="print:hidden">
        <Breadcrumbs
          items={[
            { name: 'Associations', href: '/associations' },
            { name: 'Présentation à imprimer', href: '/associations/presentation' },
          ]}
        />
        <p className="mt-4 max-w-[40em]">
          Une page A4 à imprimer, ou à enregistrer en PDF pour la joindre à un email, pour présenter {site.name} au bureau de votre association.
        </p>
        <div className="mt-5">
          <PrintButton />
        </div>
      </div>

      <article className="mt-8 rounded-carte border border-ligne bg-white p-5 shadow-carte sm:p-8 print:mt-0 print:rounded-none print:border-0 print:p-0 print:text-petit print:leading-snug print:shadow-none">
        <header className="border-b-2 border-encre pb-4 print:pb-3">
          <p className="font-bold text-sapin-700">
            {site.name} · {site.tagline}
          </p>
          <h1 className="mt-1 text-[1.75rem] leading-tight sm:text-[2.125rem] print:text-[1.625rem]">Préparer votre groupe à l’examen civique</h1>
          <p className="mt-1 text-encre-doux">Présentation pour le bureau de votre association ou de votre structure</p>
        </header>

        <Block title={`Ce qu’est ${site.name}`} className="mt-5 print:mt-3">
          <p>
            {site.name} est un site d’entraînement à l’examen civique, demandé pour la carte de séjour pluriannuelle, la carte de résident et la
            naturalisation. Chaque question est corrigée et expliquée en français simple, avec sa source, et peut être écoutée à voix haute, sur
            téléphone ou sur ordinateur. C’est une plateforme indépendante, sans lien avec l’administration : elle aide à s’entraîner, sans
            promettre la réussite.
          </p>
        </Block>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 print:mt-3 print:grid-cols-2 print:gap-6">
          <Block title="Ce que reçoit chaque personne">
            <p>
              {seatMonths ? `${seatMonths} mois d’accès Premium` : 'L’accès Premium'}, à partir du jour où elle active sa place depuis son compte
              gratuit :
            </p>
            <Checks
              items={[
                'tous les énoncés officiels de sa démarche, avec la réponse expliquée et sa source ;',
                'des examens blancs illimités au format de l’examen : 40 questions, 45 minutes ;',
                'les questions manquées, qui reviennent jusqu’à ce qu’elles soient retenues ;',
                'la lecture à voix haute et un lexique des mots difficiles.',
              ]}
            />
          </Block>

          <Block title="Prix des packs">
            {plans.length > 0 ? (
              <>
                <table className="w-full border-collapse">
                  <caption className="sr-only">Prix des packs de places, toutes taxes comprises</caption>
                  <thead className="sr-only">
                    <tr>
                      <th scope="col">Pack</th>
                      <th scope="col">Prix</th>
                      <th scope="col">Par personne</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plans.map((plan) => (
                      <tr key={plan.code} className="border-b border-ligne">
                        <th scope="row" className="py-1.5 pr-3 text-left font-bold print:py-1">
                          {plan.seats} places
                        </th>
                        <td className="py-1.5 pr-3 text-right font-bold print:py-1">{formatPrice(plan.priceCents, plan.currency)}</td>
                        <td className="py-1.5 text-right print:py-1">{formatPrice(Math.round(plan.priceCents / plan.seats), plan.currency)} par personne</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2">À partir de {LARGE_ORDER.seats} places : sur devis.</p>
                <p className="mt-1 text-encre-doux">
                  Prix TTC au {today}, payés une seule fois, sans abonnement.
                  {activationMonths && <> Places à activer dans les {activationMonths} mois.</>}
                  {pass && (
                    <>
                      {' '}
                      Pour comparer : le pass individuel coûte {formatPrice(pass.priceCents, pass.currency)} pour {planMonths(pass)}.
                    </>
                  )}
                </p>
              </>
            ) : (
              <p>Les prix à jour sont sur {host}/associations.</p>
            )}
          </Block>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 print:mt-3 print:grid-cols-2 print:gap-6">
          <Block title="Ce que voit la structure">
            <Checks
              items={[
                'le nombre de places activées et disponibles ;',
                'pour chaque personne, un email masqué et la date d’activation ;',
                'les chiffres du groupe, sans nom, à partir de 5 personnes ;',
                'l’email complet et la progression d’une personne, seulement si elle l’accepte.',
              ]}
            />
          </Block>
          <Block title="Ce qu’elle ne voit pas">
            <Checks
              items={[
                'la progression et l’email complet d’une personne qui n’a pas donné son accord ;',
                'les réponses données, question par question.',
              ]}
              mark="cross"
            />
            <p className="mt-2 text-encre-doux">Chaque personne peut changer d’avis à tout moment, depuis son compte.</p>
          </Block>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2 print:mt-3 print:grid-cols-2 print:gap-6">
          <Block title="Des places d’essai">
            <p>
              Pour tester avec une partie de votre groupe avant de vous engager, demandez quelques places d’essai : nous les ouvrons sur simple
              demande, par email ou avec le formulaire en ligne.
            </p>
          </Block>
          <Block title="Paiement par carte ou sur facture">
            <ul className="grid gap-1">
              <li>
                <strong>Par carte</strong>,{' '}
                {cardPayment
                  ? 'en ligne, depuis le compte de la personne qui coordonne : les places sont ouvertes dès le paiement.'
                  : 'en ligne : bientôt ouvert. En attendant, demandez une facture.'}
              </li>
              <li>
                <strong>Sur facture</strong>, par virement à 30 jours : places ouvertes dès réception du virement, ou dès le bon de commande pour
                les collectivités.
              </li>
            </ul>
          </Block>
        </div>

        <section aria-labelledby="qui-contacter" className="mt-5 rounded-carte border-2 border-sapin-700 p-4 print:mt-3 print:break-inside-avoid print:p-3">
          <h2 id="qui-contacter" className={blockTitle}>
            Qui contacter
          </h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2">
            <strong>
              {organizationContact.name}, {organizationContact.role}
              <span aria-hidden="true">&nbsp;·</span>
            </strong>
            <a
              href={contactMailto}
              className="inline-flex min-h-11 items-center font-bold text-sapin-700 underline underline-offset-4 print:min-h-0 print:text-encre print:no-underline"
            >
              {organizationContact.email}
            </a>
          </p>
          <p>
            Ou le formulaire en ligne : <strong>{host}/associations</strong>. Réponse sous 3 jours ouvrés, par email.
          </p>
        </section>

        <footer className="mt-4 text-encre-doux print:mt-3">
          {/* L'indépendance est déjà dite dans « Ce qu'est Repère » : ici, l'éditeur et l'adresse du site, sur une ligne. */}
          <p>
            Éditeur : {seller.name}, {seller.address} · {host}
          </p>
        </footer>
      </article>
    </div>
  );
}

const blockTitle = 'text-[1.25rem] leading-snug print:text-[1.0625rem]';

function Block({ title, className = '', children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={`print:break-inside-avoid ${className}`}>
      <h2 className={blockTitle}>{title}</h2>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

/** Liste à coches ; `cross` pour ce que la structure ne voit pas. Les marques restent lisibles en noir et blanc. */
function Checks({ items, mark = 'check' }: { items: string[]; mark?: 'check' | 'cross' }) {
  return (
    <ul className="mt-1.5 grid gap-1">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2">
          {mark === 'check' ? (
            <CheckIcon className="mt-1 size-4 flex-none text-sapin-700" />
          ) : (
            <svg viewBox="0 0 24 24" className="mt-1 size-4 flex-none text-encre-doux" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
