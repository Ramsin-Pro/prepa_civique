'use client';

import { useId, useState } from 'react';
import { examPassSentence, passForExam } from '@/lib/exam-countdown';
import { formatPrice } from '@/lib/labels';
import { featuredPlan, perDayLabel, planMonths } from '@/lib/plans';
import type { Guarantee, Me, PaymentProvider, Plan } from '@/lib/types';
import { CheckoutForm } from './checkout-form';

/**
 * Choix de la durée du pass (décision n° 32) : trois cases bien distinctes, le 3 mois coché par défaut et recommandé
 * (jamais « le plus choisi » sans chiffres réels), puis le paiement de la formule cochée. Un seul formulaire de paiement à la fois.
 * Avec une date d'examen (P2-4 de l'audit du 21/11/2026), une phrase factuelle aide à choisir : le pass le plus court qui
 * dure jusqu'à l'examen est coché, et « Recommandé » ne contredit jamais cette phrase.
 */
export function PassChooser({
  plans,
  me,
  provider,
  guarantee,
  examDays = null,
}: {
  plans: Plan[];
  me: Me | null;
  provider: PaymentProvider;
  /** Garantie « satisfait ou remboursé » : durée, et si elle vaut encore pour ce compte. */
  guarantee: Guarantee;
  /** Jours avant l'examen saisi par la personne ; null sans date, ou si la date est passée. */
  examDays?: number | null;
}) {
  const featured = featuredPlan(plans);
  const forExam = examDays !== null ? passForExam(plans, examDays) : null;
  const examSentence = examDays !== null ? examPassSentence(plans, examDays) : null;
  const [code, setCode] = useState(forExam?.code ?? featured?.code ?? plans[0]?.code ?? '');
  const name = useId();
  const selected = plans.find((plan) => plan.code === code) ?? featured;
  if (!selected) return null;

  return (
    <div className="grid gap-5">
      <fieldset>
        <legend className="font-bold">Choisissez la durée de votre accès</legend>
        {examSentence && <p className="mt-2 rounded-xl bg-sapin-50 px-3 py-2.5 text-petit">{examSentence}</p>}
        <div className="mt-3 grid gap-2.5">
          {plans.map((plan) => {
            const checked = plan.code === code;
            return (
              <label
                key={plan.code}
                className={`relative flex min-h-16 cursor-pointer items-center gap-3 rounded-carte border-2 px-4 py-3 transition-colors ${
                  checked ? 'border-sapin-700 bg-sapin-50' : 'border-ligne bg-white hover:border-sapin-500'
                }`}
              >
                <input
                  type="radio"
                  name={name}
                  value={plan.code}
                  checked={checked}
                  onChange={() => setCode(plan.code)}
                  className="size-5 flex-none accent-[var(--color-sapin-700)]"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-bold">
                    {planMonths(plan)}
                    {plan.code === featured?.code && plans.length > 1 && (!forExam || forExam.code === featured.code) && (
                      <span className="rounded-full bg-ocre-100 px-2 py-0.5 text-petit font-bold text-ocre-700">Recommandé</span>
                    )}
                  </span>
                  <span className="block text-petit text-encre-doux">{perDayLabel(plan)}</span>
                </span>
                <span className="flex-none font-titre text-[1.5rem] font-semibold">{formatPrice(plan.priceCents, plan.currency)}</span>
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-petit text-encre-doux">Paiement unique, sans renouvellement automatique, quelle que soit la durée.</p>
      </fieldset>
      <CheckoutForm key={selected.code} plan={selected} me={me} provider={provider} guarantee={guarantee} />
    </div>
  );
}
