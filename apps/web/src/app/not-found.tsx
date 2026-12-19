import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClasses } from '@/components/button';
import { NavIcon, type NavIconName } from '@/components/nav-icons';

export const metadata: Metadata = { title: 'Page introuvable', robots: { index: false } };

const destinations: { href: string; label: string; icon: NavIconName }[] = [
  { href: '/entrainement', label: 'S’entraîner', icon: 'train' },
  { href: '/examen-blanc', label: 'Passer un examen blanc', icon: 'exam' },
  { href: '/fiches', label: 'Lire les fiches', icon: 'sheets' },
  { href: '/faq', label: 'Questions fréquentes', icon: 'help' },
];

// Page introuvable : rassurer (ce n'est pas la faute de la personne), puis proposer où aller.
export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:py-20">
      <span className="mx-auto grid size-16 place-items-center rounded-full bg-ocre-100 text-ocre-700">
        <NavIcon name="compass" className="size-8" />
      </span>
      <h1 className="mt-6 text-[2.125rem] leading-tight">Cette page n’existe pas</h1>
      <p className="mt-3 text-encre-doux">
        Ce n’est pas grave : l’adresse est peut-être incomplète, ou la page a été déplacée. Voici où vous pouvez aller.
      </p>
      <Link href="/" className={buttonClasses('primary', 'mt-8')}>
        Retour à l’accueil
      </Link>
      <ul className="mt-8 grid gap-3 text-left sm:grid-cols-2">
        {destinations.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="flex min-h-14 items-center gap-3 rounded-carte border border-ligne bg-white p-3 font-bold hover:border-sapin-500 hover:text-sapin-700">
              <span className="grid size-10 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700">
                <NavIcon name={item.icon} className="size-5" />
              </span>
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-petit text-encre-doux">
        Toujours perdu ?{' '}
        <Link href="/contact" className="font-bold text-sapin-700 underline underline-offset-4">
          Écrivez-nous
        </Link>
        , on vous répond.
      </p>
    </div>
  );
}
