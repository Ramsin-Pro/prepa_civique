import Link from 'next/link';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { buttonClasses } from '@/components/button';
import { NavIcon, type NavIconName } from '@/components/nav-icons';
import { jsonLd, organization, pageMetadata, publicUrl } from '@/lib/seo';
import { hosts, seller, site } from '@/lib/site';

export const metadata = pageMetadata({
  title: 'Qui sommes-nous ?',
  description: `${site.name} est édité par ${seller.name}, une entreprise installée à Fresnes (Val-de-Marne). Une plateforme indépendante de l’administration, qui ne vend aucune attestation.`,
  path: '/qui-sommes-nous',
});

// Ce qui fait peur à notre public : les faux sites officiels et la vente d'attestations. On y répond en premier.
const promises: { title: string; text: string; icon: NavIconName }[] = [
  {
    title: 'Nous ne sommes pas l’administration',
    text: 'Nous ne faisons pas passer l’examen et nous ne pouvons pas vous y inscrire. Personne ne peut vous vendre l’attestation : il faut réussir l’examen officiel.',
    icon: 'admin',
  },
  {
    title: 'Chaque réponse a sa source',
    text: 'Les énoncés viennent de la liste officielle publiée par le ministère. Chaque réponse renvoie à un texte officiel : vous pouvez la vérifier vous-même.',
    icon: 'source',
  },
  {
    title: 'Relu avant d’être publié',
    text: 'Les explications sont rédigées par notre équipe et relues par une autre personne avant d’être publiées. Une erreur ? Signalez-la depuis la question : nous la corrigeons.',
    icon: 'repeat',
  },
  {
    title: 'Pas de publicité, pas de revente de données',
    text: 'Le site vit du pass Premium et des offres pour les associations. Nous ne vendons pas vos données et nous ne vous demandons jamais de document d’identité.',
    icon: 'price',
  },
];

// Page « Qui sommes-nous » (audit conversion, P1-2) : l'éditeur, ce qu'il fait et ne fait pas, comment le joindre.
export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={jsonLd({
          '@type': 'AboutPage',
          name: `Qui sommes-nous ? · ${site.name}`,
          url: `${publicUrl}/qui-sommes-nous`,
          publisher: {
            ...organization,
            address: { '@type': 'PostalAddress', streetAddress: '27 rue des Frères Lumière', postalCode: '94260', addressLocality: 'Fresnes', addressCountry: 'FR' },
          },
        })}
      />
      <Breadcrumbs items={[{ name: 'Qui sommes-nous ?', href: '/qui-sommes-nous' }]} />
      <h1 className="mt-2 text-[2.125rem] leading-tight sm:text-[2.75rem]">Qui sommes-nous ?</h1>
      <p className="mt-4 max-w-2xl text-[1.1875rem]">
        {site.name} est édité par <strong>{seller.name}</strong>, une entreprise installée à Fresnes, dans le Val-de-Marne. Nous aidons les
        personnes qui demandent une carte de séjour, une carte de résident ou la nationalité française à se préparer à l’examen civique.
      </p>

      <ul className="mt-10 grid gap-4 sm:grid-cols-2">
        {promises.map((item) => (
          <li key={item.title} className="rounded-carte border border-ligne bg-white p-6 shadow-carte">
            <span className="grid size-11 place-items-center rounded-full bg-sapin-50 text-sapin-700">
              <NavIcon name={item.icon} className="size-6" />
            </span>
            <h2 className="mt-4 font-texte text-[1.1875rem] font-bold tracking-normal">{item.title}</h2>
            <p className="mt-2 text-petit text-encre-doux">{item.text}</p>
          </li>
        ))}
      </ul>

      <section aria-labelledby="editeur" className="mt-10 rounded-carte border border-ligne bg-white p-6 shadow-carte">
        <h2 id="editeur" className="text-[1.375rem]">
          L’entreprise
        </h2>
        <dl className="mt-4 grid gap-3 sm:grid-cols-[12rem_1fr]">
          <dt className="font-bold">Éditeur</dt>
          <dd>{seller.name}</dd>
          <dt className="font-bold">Adresse</dt>
          <dd>{seller.address}</dd>
          <dt className="font-bold">Hébergement du site</dt>
          <dd>
            {hosts.site.name}, serveurs à {hosts.site.region}
          </dd>
          <dt className="font-bold">Application et données</dt>
          <dd>{hosts.api.name}</dd>
        </dl>
        <p className="mt-4 text-petit text-encre-doux">
          Les informations complètes (immatriculation, directeur de la publication, hébergeurs) sont dans les{' '}
          <Link href="/mentions-legales" className="font-bold text-sapin-700 underline underline-offset-4">
            mentions légales
          </Link>
          . Ce que nous faisons de vos données est expliqué dans la{' '}
          <Link href="/confidentialite" className="font-bold text-sapin-700 underline underline-offset-4">
            politique de confidentialité
          </Link>
          .
        </p>
      </section>

      <section aria-labelledby="ecrire" className="mt-6 flex flex-col items-start gap-4 rounded-carte bg-sapin-50 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="ecrire" className="text-[1.375rem]">
            Une question ?
          </h2>
          <p className="mt-1 text-encre-doux">
            Sur le site, votre compte ou un paiement : écrivez-nous, une personne vous répond. Nous ne pouvons pas répondre sur votre dossier
            personnel : pour cela, adressez-vous à votre préfecture.
          </p>
        </div>
        <Link href="/contact" className={buttonClasses('primary', 'flex-none')}>
          Nous écrire
        </Link>
      </section>
    </div>
  );
}
