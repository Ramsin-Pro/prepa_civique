import { prisma } from '../db.js';
import type { OrderStatus, PlanAudience, Prisma } from '../generated/prisma/client.js';

// Garantie « satisfait ou remboursé » (décision n° 33) : un engagement commercial en plus de la loi. Pass individuels
// seulement (jamais les packs des structures), sur simple demande dans les 7 jours qui suivent le paiement, une seule
// fois par compte. L'accès lié à la commande est retiré dès la demande.

export const GUARANTEE_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Raison pour laquelle une commande ne peut pas être remboursée par la garantie. */
export type GuaranteeBlock =
  /** Déjà remboursée, ou contestée auprès de la banque (le litige la passe en remboursée). */
  | 'refunded'
  /** Pack de places d'une structure : offre B2B, hors garantie. */
  | 'pack'
  /** Commande pas (ou plus) payée. */
  | 'not_paid'
  /** Plus de 7 jours depuis le paiement. */
  | 'window_closed'
  /** Le compte a déjà été remboursé une fois (garantie, geste de l'équipe ou litige). */
  | 'guarantee_already_used';

export type GuaranteeStatus = { refundableUntil: Date | null; refundBlockedReason: GuaranteeBlock | null };

type OrderForGuarantee = { status: OrderStatus; paidAt: Date | null; plan: { audience: PlanAudience } };

/** Fin du délai de la garantie : 7 jours après le paiement. */
export const guaranteeDeadline = (paidAt: Date) => new Date(paidAt.getTime() + GUARANTEE_DAYS * DAY_MS);

/**
 * Le compte a-t-il déjà été remboursé une fois ? Toute commande individuelle remboursée compte, quelle qu'en soit
 * l'origine (garantie, remboursement par l'équipe, litige bancaire) : la garantie ne vaut alors plus pour les achats suivants.
 */
export async function guaranteeUsed(userId: string, db: Prisma.TransactionClient = prisma) {
  return (await db.order.count({ where: { userId, status: 'REFUNDED', plan: { audience: 'INDIVIDUAL' } } })) > 0;
}

/** Date limite pour demander le remboursement, ou la raison pour laquelle ce n'est pas (plus) possible. */
export function guaranteeStatus(order: OrderForGuarantee, used: boolean, now = new Date()): GuaranteeStatus {
  const blocked = (reason: GuaranteeBlock): GuaranteeStatus => ({ refundableUntil: null, refundBlockedReason: reason });
  if (order.status === 'REFUNDED') return blocked('refunded');
  if (order.plan.audience !== 'INDIVIDUAL') return blocked('pack');
  if (order.status !== 'PAID' || !order.paidAt) return blocked('not_paid');
  const deadline = guaranteeDeadline(order.paidAt);
  if (deadline <= now) return blocked('window_closed');
  if (used) return blocked('guarantee_already_used');
  return { refundableUntil: deadline, refundBlockedReason: null };
}
