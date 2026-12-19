import { audit } from '../audit.js';
import { prisma } from '../db.js';
import { HttpError, notFound } from '../http/errors.js';
import { sendMail } from '../mail/mailer.js';
import { guaranteeRefundMail } from '../mail/templates.js';
import { formatPrice, refundInTransaction } from './fulfillment.js';
import { GUARANTEE_DAYS, guaranteeStatus, guaranteeUsed } from './guarantee.js';
import { refundStripePayment, stripe } from './stripe.js';

// Demande de remboursement par la personne elle-même, au titre de la garantie « satisfait ou remboursé » (décision n° 33).

// Le remboursement chez Stripe se fait pendant la transaction : il doit répondre bien avant qu'elle n'expire, nouvelle
// tentative comprise (2 × 10 s, plus l'attente entre les deux, reste sous les 30 s).
const STRIPE_TIMEOUT_MS = 10_000;
const STRIPE_RETRIES = 1;
const TRANSACTION_TIMEOUT_MS = 30_000;

const refusals = {
  not_refundable: () => new HttpError(409, 'not_refundable', 'Cette commande ne peut pas être remboursée en ligne. Pour toute question, écrivez-nous depuis la page Contact.'),
  pack: () =>
    new HttpError(409, 'not_refundable', 'La garantie « satisfait ou remboursé » concerne les pass individuels. Pour un pack de places, écrivez-nous depuis la page Contact.'),
  refunded: () => new HttpError(409, 'not_refundable', 'Cette commande est déjà remboursée.'),
  window_closed: () =>
    new HttpError(409, 'refund_window_closed', `Le délai de ${GUARANTEE_DAYS} jours après le paiement est passé : la garantie ne s’applique plus à cette commande.`),
  guarantee_already_used: () =>
    new HttpError(409, 'guarantee_already_used', 'Vous avez déjà été remboursé une fois : la garantie « satisfait ou remboursé » ne vaut qu’une fois par personne.'),
};

/**
 * Remboursement total d'un pass individuel payé il y a moins de 7 jours, si le compte n'a jamais été remboursé.
 *
 * Tout se passe dans une seule transaction :
 * - un verrou par compte empêche deux demandes simultanées (deux onglets, deux commandes) de passer chacune la règle
 *   « une fois par personne » ;
 * - la ligne de la commande est verrouillée, puis relue : un remboursement par l'équipe ou une notification de Stripe
 *   arrivée entre-temps est vu ;
 * - l'accès est retiré, puis Stripe rembourse. Si Stripe refuse, tout est annulé : l'accès reste ouvert et rien n'est
 *   écrit. Si Stripe accepte, la commande est déjà « remboursée » au moment où sa notification charge.refunded arrive :
 *   le webhook ne la trouve plus parmi les commandes payées et ne fait rien (pas de double retrait, pas d'erreur).
 *   Une notification reçue pendant la transaction attend le verrou de la ligne, puis ne trouve plus de commande payée.
 */
export async function requestGuaranteeRefund(userId: string, orderId: string) {
  const now = new Date();
  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`garantie:${userId}`}))`;
      const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM orders WHERE id = ${orderId}::uuid AND user_id = ${userId}::uuid FOR UPDATE`;
      if (locked.length === 0) throw notFound('Commande introuvable.');

      const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
          status: true,
          paidAt: true,
          amountCents: true,
          currency: true,
          provider: true,
          providerPaymentId: true,
          plan: { select: { name: true, audience: true } },
          user: { select: { email: true } },
        },
      });
      const { refundBlockedReason } = guaranteeStatus(order, await guaranteeUsed(userId, tx), now);
      if (refundBlockedReason === 'not_paid') throw refusals.not_refundable();
      if (refundBlockedReason) throw refusals[refundBlockedReason]();
      if (order.provider === 'stripe' && (!stripe || !order.providerPaymentId)) {
        throw new HttpError(
          503,
          'payment_unavailable',
          'Le remboursement en ligne est indisponible pour le moment. Écrivez-nous depuis la page Contact : la garantie reste valable pour votre demande.',
        );
      }

      // Accès retiré tout de suite, dans la même transaction que les vérifications.
      if (!(await refundInTransaction(tx, orderId, now))) throw refusals.refunded();

      let refund: { id: string; amount: number } = { id: `simulation_refund_${orderId}`, amount: order.amountCents };
      if (order.provider === 'stripe' && stripe && order.providerPaymentId) {
        try {
          // Même clé et mêmes paramètres que le remboursement du back-office : Stripe ne rembourse jamais deux fois.
          // Déjà remboursé depuis le tableau de bord Stripe (null) : la demande aboutit, la notification suivra sans effet.
          refund =
            (await refundStripePayment(
              stripe,
              { id: orderId, providerPaymentId: order.providerPaymentId },
              { timeout: STRIPE_TIMEOUT_MS, maxNetworkRetries: STRIPE_RETRIES },
            )) ?? { id: 'deja_rembourse_chez_stripe', amount: order.amountCents };
        } catch (error) {
          console.error(`Stripe : remboursement refusé pour la commande ${orderId}`, error);
          throw new HttpError(502, 'refund_failed', 'Le remboursement n’a pas pu être lancé. Votre accès Premium est gardé. Réessayez dans quelques minutes, ou écrivez-nous depuis la page Contact.');
        }
      }
      return { order, refund };
    },
    { timeout: TRANSACTION_TIMEOUT_MS },
  );

  const amount = formatPrice(result.refund.amount, result.order.currency);
  await audit(userId, 'order.guarantee_refund', 'order', orderId, {
    provider: result.order.provider,
    refundId: result.refund.id,
    amountCents: result.refund.amount,
  });
  await sendMail(guaranteeRefundMail(result.order.user.email, { planName: result.order.plan.name, amount, orderId }));
  return { amount, amountCents: result.refund.amount, currency: result.order.currency, refundedAt: now };
}
