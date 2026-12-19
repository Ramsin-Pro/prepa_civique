import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { LogoutButton } from '@/components/account/logout-button';
import { ExamDateForm } from '@/components/account/exam-date-form';
import { buttonClasses } from '@/components/button';
import { DailyCard } from '@/components/daily-card';
import { WeekDots } from '@/components/week-dots';
import { PremiumBadge } from '@/components/header-menu';
import { ArrowRightIcon, ClockIcon, GroupIcon } from '@/components/icons';
import { MasteryBar, MasteryLegend, RETAINED_EXPLANATION } from '@/components/mastery-bar';
import { PendingInvitation } from '@/components/organizations/join';
import { apiGet, getFreeOffer, getMe, resolvePath } from '@/lib/api';
import { frenchDateFormat, plural } from '@/lib/labels';
import { nextStep } from '@/lib/next-step';
import type { ExamHistory, ExamSummary, Me, Progress } from '@/lib/types';

export const metadata: Metadata = { title: 'Mon suivi', robots: { index: false } };
export const dynamic = 'force-dynamic';

const dateFormat = frenchDateFormat({ day: 'numeric', month: 'long', year: 'numeric' });
const shortDate = frenchDateFormat({ day: 'numeric', month: 'short' });
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Rythme proposé avant la date d'examen : les questions pas encore retenues, réparties sur les jours restants.
 * Un repère pour s'organiser, jamais une promesse de réussite (E13).
 */
function studyPlan(examDate: string, progress: Progress) {
  const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
  const days = Math.round((new Date(examDate.slice(0, 10)).getTime() - today) / DAY_MS);
  const remaining = Math.max(0, progress.totals.questions - progress.totals.mastered);
  return { days, remaining, perDay: days > 0 ? Math.ceil(remaining / days) : remaining };
}

// Tableau de bord de l'apprenant (E06) : la prochaine étape d'abord, puis la progression, l'accès et le rythme.
export default async function LearnerSpacePage() {
  const me = await getMe();
  if (!me) redirect('/connexion?suite=/espace');

  let progress: Progress | null = null;
  let history: ExamHistory | null = null;
  try {
    const path = await resolvePath(me.path?.slug);
    if (path) {
      [progress, history] = await Promise.all([
        apiGet<Progress>(`/api/progress?path=${path.slug}`, { personal: true }),
        apiGet<ExamHistory>(`/api/exams?path=${path.slug}`, { personal: true }),
      ]);
    }
  } catch {
    // La page reste utile sans la progression (accès, compte).
  }

  const step = nextStep(progress);
  // Compte gratuit : combien de questions du parcours sont ouvertes (audit conversion, P1-6). Le Premium ouvre tout.
  const free = me.premium.active ? null : await getFreeOffer();
  const freeOpen = free && progress ? progress.topics.reduce((sum, topic) => sum + Math.min(topic.total, free.questionsPerTopic), 0) : null;
  const lastExam = history?.finished[0] ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <section
        aria-labelledby="bienvenue"
        className="relative overflow-hidden rounded-carte bg-sapin-900 p-6 text-white shadow-carte sm:p-8"
      >
        <RouteDecoration />
        <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-petit font-bold uppercase tracking-[0.08em] text-sapin-100">
                {progress ? progress.path.title : 'Mon suivi'}
              </p>
              {me.premium.active && <PremiumBadge />}
            </div>
            <h1 id="bienvenue" className="mt-3 text-[2.125rem] leading-tight text-white sm:text-[2.75rem]">
              Bonjour !
            </h1>
            <p className="mt-3 max-w-xl text-[1.125rem] text-white/85">{step.text}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={step.href} className={buttonClasses('accent')}>
                {step.label}
                <ArrowRightIcon className="size-5" />
              </Link>
              <Link
                href={progress ? `/examen-blanc?parcours=${progress.path.slug}` : '/examen-blanc'}
                className={buttonClasses('inverse')}
              >
                Examen blanc
              </Link>
            </div>
          </div>
          {progress && (
            <div className="flex flex-col items-center gap-2">
              <ProgressRing known={progress.totals.known} mastered={progress.totals.mastered} total={progress.totals.questions} />
              {freeOpen !== null && freeOpen < progress.totals.questions && (
                <p className="max-w-[16rem] text-center text-petit text-white/85">
                  {freeOpen} questions sur {progress.totals.questions} sont ouvertes avec le compte gratuit.{' '}
                  <Link href="/tarifs#pass" className="font-bold text-white underline underline-offset-4">
                    Voir le pass Premium
                  </Link>
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {history?.active && (
        <Banner tone="ocre">
          <p className="flex items-center gap-2">
            <ClockIcon className="size-5 flex-none text-ocre-700" />
            <span>
              <strong>Vous avez un examen blanc en cours.</strong> Le chronomètre continue de tourner.
            </span>
          </p>
          <Link href={`/examen-blanc/${history.active.id}`} className={buttonClasses('primary')}>
            Reprendre l’examen
          </Link>
        </Banner>
      )}
      {me.organization.owned && (
        <Banner tone="sapin">
          <p className="flex items-center gap-2">
            <GroupIcon className="size-5 flex-none text-sapin-700" />
            <span>
              <strong>Vous gérez l’espace de votre structure, {me.organization.owned}.</strong> Places, lien d’invitation et suivi du groupe.
            </span>
          </p>
          <Link href="/espace/structure" className={buttonClasses('primary')}>
            Ouvrir ma structure
          </Link>
        </Banner>
      )}
      {!me.organization.memberOf && (
        <div className="mt-4 empty:hidden">
          <PendingInvitation />
        </div>
      )}

      {progress && (
        <dl className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Questions réussies" value={`${progress.totals.known}`} detail={`sur ${progress.totals.questions}, dernière réponse juste`} />
          <Stat label="Questions retenues" value={`${progress.totals.mastered}`} detail="réussies encore après quelques jours" />
          <Stat
            label="À revoir maintenant"
            value={`${progress.totals.toReview}`}
            detail={progress.totals.toReview > 0 ? 'le bon moment pour les retenir' : 'rien pour l’instant'}
            highlight={progress.totals.toReview > 0}
          />
          <LastExamStat exam={lastExam} />
        </dl>
      )}

      {progress && (
        <div className="mt-6">
          <DailyCard pathSlug={progress.path.slug} toReview={progress.totals.toReview} />
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section aria-labelledby="themes" className="rounded-carte border border-ligne bg-white p-6 shadow-carte">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="themes" className="text-[1.375rem]">
              Mes thèmes
            </h2>
            <Link href="/progression" className="text-petit font-bold text-sapin-700 underline-offset-4 hover:underline">
              Détail par thème
            </Link>
          </div>
          {progress && progress.topics.length > 0 ? (
            <ul className="mt-4 divide-y divide-ligne">
              {progress.topics.map((topic) => (
                <li key={topic.slug}>
                  <Link
                    href={`/entrainement/${progress.path.slug}/${topic.slug}`}
                    className="group grid gap-2 py-4 hover:text-sapin-700"
                    aria-label={`${topic.title} : ${topic.known} questions réussies sur ${topic.total}, dont ${topic.mastered} retenues. S’entraîner sur ce thème`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-bold">{topic.title}</span>
                      <span className="flex flex-none items-center gap-2 text-petit text-encre-doux group-hover:text-sapin-700">
                        {topic.known} / {topic.total}
                        <ArrowRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </span>
                    <MasteryBar label={`Questions réussies, ${topic.title}`} known={topic.known} mastered={topic.mastered} seen={topic.seen} total={topic.total} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-encre-doux">Commencez par un thème : chaque réponse est corrigée et expliquée.</p>
          )}
          {progress && (
            <>
              <MasteryLegend className="mt-2" />
              <p className="mt-3 text-petit text-encre-doux">{RETAINED_EXPLANATION}</p>
            </>
          )}
        </section>

        <div className="grid content-start gap-4">
          <AccessCard me={me} />
          <section aria-labelledby="rythme" className="rounded-carte border border-ligne bg-white p-6 shadow-carte">
            <h2 id="rythme" className="text-[1.375rem]">
              Mon rythme
            </h2>
            {progress && (
              <div className="mt-4 border-b border-ligne pb-4">
                <h3 className="font-texte text-[1.0625rem] font-bold tracking-normal">Ma semaine</h3>
                <div className="mt-3">
                  <WeekDots week={progress.week} />
                </div>
              </div>
            )}
            {me.examDate && progress ? (
              <StudyPlanText examDate={me.examDate} progress={progress} />
            ) : (
              <>
                <p className="mt-4">Indiquez la date de votre examen : on vous propose un rythme pour tout voir avant.</p>
                <ExamDateForm initial={me.examDate} />
              </>
            )}
            {!me.reminders && (
              <p className="mt-4 border-t border-ligne pt-4 text-petit text-encre-doux">
                Recevez un rappel par email quand des questions sont à revoir :{' '}
                <Link href="/espace/compte#demarche" className="font-bold text-sapin-700 underline underline-offset-4">
                  activer les rappels
                </Link>
                .
              </p>
            )}
          </section>
        </div>
      </div>

      <nav aria-labelledby="raccourcis" className="mt-8">
        <h2 id="raccourcis" className="text-[1.375rem]">
          Raccourcis
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: '/fiches', label: 'Fiches de révision', detail: 'L’essentiel de chaque thème', icon: <BookIcon /> },
            ...(progress
              ? [
                  {
                    href: `/entrainement/${progress.path.slug}/revisions`,
                    label: 'À revoir',
                    detail: progress.totals.toReview > 0 ? plural(progress.totals.toReview, 'question à revoir maintenant', 'questions à revoir maintenant') : 'Rien à revoir pour l’instant',
                    icon: <RetryIcon />,
                  },
                  {
                    href: `/entrainement/${progress.path.slug}/favoris`,
                    label: 'Mes favoris',
                    detail: progress.totals.favorites > 0 ? plural(progress.totals.favorites, 'question gardée', 'questions gardées') : 'Gardez les questions difficiles',
                    icon: <StarIcon />,
                  },
                ]
              : []),
            { href: '/espace/compte', label: 'Mon compte et mes données', detail: 'Démarche, rappels, mot de passe', icon: <UserIcon /> },
            { href: '/espace/temoignage', label: 'Donner mon avis', detail: 'Aidez-nous à améliorer le site', icon: <ChatIcon /> },
            ...(me.staff ? [{ href: '/admin', label: 'Back-office', detail: 'Contenus, relecture, ventes', icon: <ShieldIcon /> }] : []),
          ].map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="group flex min-h-18 items-center gap-4 rounded-carte border border-ligne bg-white p-4 transition-colors hover:border-sapin-500"
              >
                <span className="grid size-11 flex-none place-items-center rounded-full bg-sapin-50 text-sapin-700">{link.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold group-hover:text-sapin-700">{link.label}</span>
                  <span className="block text-petit text-encre-doux">{link.detail}</span>
                </span>
                <ArrowRightIcon className="size-5 flex-none text-encre-doux transition-transform group-hover:translate-x-0.5 group-hover:text-sapin-700" />
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-ligne pt-6">
        <p className="text-petit text-encre-doux">
          Connecté avec <strong className="text-encre">{me.email}</strong>
        </p>
        <LogoutButton className="min-h-11 text-petit" />
      </div>
    </div>
  );
}

function Banner({ tone, children }: { tone: 'ocre' | 'sapin'; children: ReactNode }) {
  const border = tone === 'ocre' ? 'border-ocre-500 bg-ocre-100/40' : 'border-sapin-500 bg-sapin-50';
  return <div className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-carte border-2 ${border} p-5`}>{children}</div>;
}

/**
 * L'anneau du tableau de bord : les questions réussies (vert clair) et, par-dessus, celles déjà retenues (ocre).
 * Il dit ce qui a été travaillé, jamais une probabilité de réussite : pas de pourcentage global.
 */
function ProgressRing({ known, mastered, total }: { known: number; mastered: number; total: number }) {
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const succeeded = Math.max(known, mastered);
  const arc = (value: number) => `${Math.max(((total > 0 ? Math.min(value, total) / total : 0) * circumference), 1)} ${circumference}`;
  return (
    <div className="flex flex-none flex-col items-center gap-2">
      <div
        role="meter"
        aria-label="Questions réussies sur tout le parcours"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={succeeded}
        aria-valuetext={`${succeeded} réussies sur ${total}, dont ${mastered} retenues`}
        className="relative size-32 sm:size-40"
      >
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r={radius} fill="none" stroke="rgb(255 255 255 / 0.15)" strokeWidth="10" />
          {succeeded > 0 && (
            <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--color-sapin-100)" strokeWidth="10" strokeLinecap="round" strokeDasharray={arc(succeeded)} />
          )}
          {mastered > 0 && (
            <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--color-ocre-500)" strokeWidth="10" strokeLinecap="round" strokeDasharray={arc(mastered)} />
          )}
        </svg>
        <span aria-hidden="true" className="absolute inset-0 grid place-content-center text-center">
          <span className="font-titre text-[2.25rem] font-semibold leading-none">{succeeded}</span>
          <span className="mt-1 text-petit text-white/85">réussies sur {total}</span>
        </span>
      </div>
      <p aria-hidden="true" className="text-petit text-white/85">
        dont <strong className="text-ocre-100">{mastered}</strong> retenue{mastered > 1 ? 's' : ''}
      </p>
    </div>
  );
}

function Stat({ label, value, detail, highlight = false }: { label: string; value: string; detail: string; highlight?: boolean }) {
  return (
    <div className={`rounded-carte border bg-white p-4 shadow-carte ${highlight ? 'border-ocre-500' : 'border-ligne'}`}>
      <dt className="text-petit font-bold text-encre-doux">{label}</dt>
      <dd className="mt-1 font-titre text-[1.75rem] font-semibold leading-tight">{value}</dd>
      <dd className="text-petit text-encre-doux">{detail}</dd>
    </div>
  );
}

function LastExamStat({ exam }: { exam: ExamSummary | null }) {
  if (!exam || exam.score === null) {
    return <Stat label="Dernier examen blanc" value="—" detail="pas encore passé" />;
  }
  return (
    <div className="rounded-carte border border-ligne bg-white p-4 shadow-carte">
      <dt className="text-petit font-bold text-encre-doux">Dernier examen blanc</dt>
      <dd className="mt-1 font-titre text-[1.75rem] font-semibold leading-tight">
        {exam.score} / {exam.total}
      </dd>
      <dd className="text-petit">
        {/* Examen personnalisé : pas de verdict sur le seuil (décision n° 34). */}
        {exam.mode === 'custom' ? (
          <span className="font-bold text-encre-doux">Examen personnalisé</span>
        ) : (
          <span className={exam.thresholdReached ? 'font-bold text-sapin-700' : 'font-bold text-brique-700'}>
            {exam.thresholdReached ? 'Seuil atteint' : `Seuil : ${exam.passThreshold}`}
          </span>
        )}
        <span className="text-encre-doux"> · {shortDate.format(new Date(exam.endedAt))}</span>
      </dd>
    </div>
  );
}

function AccessCard({ me }: { me: Me }) {
  if (me.premium.active && me.premium.until) {
    const until = new Date(me.premium.until);
    const daysLeft = Math.max(0, Math.ceil((until.getTime() - Date.now()) / DAY_MS));
    return (
      <section aria-labelledby="acces" className="overflow-hidden rounded-carte border border-ligne bg-white shadow-carte">
        <div className="h-1.5 bg-ocre-500" aria-hidden="true" />
        <div className="p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 id="acces" className="text-[1.375rem]">
              Mon accès
            </h2>
            <PremiumBadge />
          </div>
          <p className="mt-3">
            <strong className="font-titre text-[1.75rem] font-semibold">{plural(daysLeft, 'jour')}</strong>{' '}
            <span className="text-encre-doux">restants</span>
          </p>
          <p className="mt-1">Toutes les questions et les examens blancs illimités, jusqu’au {dateFormat.format(until)}.</p>
          {me.organization.memberOf && <p className="mt-1">Accès offert par {me.organization.memberOf}.</p>}
          <p className="mt-3 text-petit text-encre-doux">L’accès s’arrête seul à cette date : aucun renouvellement automatique.</p>
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="acces" className="rounded-carte border border-ligne bg-white p-6 shadow-carte">
      <h2 id="acces" className="text-[1.375rem]">
        Mon accès
      </h2>
      <p className="mt-2 inline-flex rounded-full bg-papier px-2.5 py-0.5 text-petit font-bold text-encre-doux">Compte gratuit</p>
      <p className="mt-3">Une partie des questions de chaque thème et un examen blanc.</p>
      <Link href="/tarifs" className={buttonClasses('primary', 'mt-4 min-h-11 text-petit')}>
        Voir le pass Premium
      </Link>
    </section>
  );
}

function StudyPlanText({ examDate, progress }: { examDate: string; progress: Progress }) {
  const plan = studyPlan(examDate, progress);
  if (plan.days < 0) {
    return (
      <p className="mt-2">
        La date de votre examen ({dateFormat.format(new Date(examDate))}) est passée.{' '}
        <Link href="/espace/compte#demarche" className="text-sapin-700 underline underline-offset-4">
          Mettre à jour la date
        </Link>
      </p>
    );
  }
  return (
    <>
      <p className="mt-3">
        <strong className="font-titre text-[1.75rem] font-semibold">{plan.days === 0 ? 'Aujourd’hui' : plural(plan.days, 'jour')}</strong>{' '}
        {plan.days > 0 && <span className="text-encre-doux">avant l’examen</span>}
      </p>
      <p className="mt-1 text-encre-doux">{dateFormat.format(new Date(examDate))}</p>
      <p className="mt-3">
        {plan.remaining === 0
          ? 'Toutes les questions sont retenues : gardez le rythme avec vos révisions.'
          : plan.days >= 14
            ? `Il reste ${plural(Math.floor(plan.days / 7), 'semaine')}. Avec 3 jours par semaine et environ ${plural(Math.ceil(plan.remaining / Math.max(1, Math.floor(plan.days / 7) * 3)), 'question')} à chaque fois, vous aurez vu toutes les questions avant l’examen.`
            : `Pour tout travailler avant, comptez environ ${plural(plan.perDay, 'question')} par jour, en plus de vos révisions.`}
      </p>
      <p className="mt-2 text-petit text-encre-doux">C’est un repère pour vous organiser, pas une promesse de réussite.</p>
      <details className="mt-3">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-petit font-bold text-sapin-700 underline underline-offset-4">
          Changer la date
        </summary>
        <ExamDateForm initial={examDate} />
      </details>
    </>
  );
}


/** Le tracé en pointillés du logo, en fond du bandeau d'accueil. */
function RouteDecoration() {
  return (
    <svg viewBox="0 0 400 200" className="pointer-events-none absolute -right-10 bottom-0 hidden h-full md:block w-[34rem] max-w-none opacity-20" aria-hidden="true">
      <path
        d="M0 170 C 90 170, 120 110, 200 110 S 320 40, 400 30"
        fill="none"
        stroke="#fff"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray="0.1 18"
      />
    </svg>
  );
}

const iconProps = { viewBox: '0 0 24 24', className: 'size-5', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;

function BookIcon() {
  return (
    <svg {...iconProps}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </svg>
  );
}
function RetryIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}
function StarIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />
    </svg>
  );
}
function UserIcon() {
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
    </svg>
  );
}
function ShieldIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" />
    </svg>
  );
}
