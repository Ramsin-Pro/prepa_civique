import { formatPrice } from './labels';
import type { Plan } from './types';

// Échelle de prix du pass Premium (décision n° 32) : 1 mois, 3 mois ou 6 mois, toujours en paiement unique.

/** Le pass mis en avant : 3 mois, sinon celui du milieu de l'échelle, sinon le seul. */
export function featuredPlan(plans: readonly Plan[]): Plan | undefined {
  return plans.find((plan) => plan.code === 'pass-3-mois') ?? plans[Math.floor(plans.length / 2)] ?? plans[0];
}

/** Le pass le moins cher, pour « dès 9 € ». */
export function cheapestPlan(plans: readonly Plan[]): Plan | undefined {
  return [...plans].sort((a, b) => a.priceCents - b.priceCents)[0];
}

/** Durée lisible : « 1 mois », « 3 mois », « 6 mois ». */
export const planMonths = (plan: Pick<Plan, 'durationDays'>) => {
  const months = Math.max(1, Math.round(plan.durationDays / 30));
  return `${months} mois`;
};

/** « moins de 16 centimes par jour » : toujours un majorant exact, jamais un arrondi flatteur. */
export const perDayLabel = (plan: Pick<Plan, 'priceCents' | 'durationDays'>) => {
  const exact = plan.priceCents % plan.durationDays === 0;
  const cents = exact ? plan.priceCents / plan.durationDays : Math.floor(plan.priceCents / plan.durationDays) + 1;
  const amount = cents < 100 ? `${cents} centimes` : formatPrice(cents);
  return exact ? `${amount} par jour` : `moins de ${amount} par jour`;
};

/** « 9 € pour 1 mois, 14 € pour 3 mois ou 19 € pour 6 mois ». */
export function ladderSentence(plans: readonly Plan[]): string {
  const parts = plans.map((plan) => `${formatPrice(plan.priceCents, plan.currency)} pour ${planMonths(plan)}`);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} ou ${parts.at(-1)}`;
}
