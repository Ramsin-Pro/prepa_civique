import Stripe from 'stripe';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { HttpError } from '../http/errors.js';
import { closeOrder } from './fulfillment.js';

// Client Stripe, seulement si une clé est configurée. La vérification de signature des notifications
// n'a besoin que du secret du webhook.
// Délai court et deux nouvelles tentatives (Stripe les rend sûres avec une clé d'idempotence) : par défaut, une requête
// attendrait 80 secondes un Stripe qui ne répond pas, bien plus que la patience de la personne ou du proxy.
export const stripe = config.stripe.secretKey ? new Stripe(config.stripe.secretKey, { timeout: 20_000, maxNetworkRetries: 2 }) : null;

const verifier = stripe ?? new Stripe('sk_test_verification_seule');

export type StripeEvent = ReturnType<typeof verifier.webhooks.constructEvent>;

export function verifyStripeSignature(rawBody: Buffer, signature: string, secret: string): StripeEvent {
  return verifier.webhooks.constructEvent(rawBody, signature, secret);
}

/** Pour les tests : en-tête de signature valide pour un corps donné. */
export function testSignature(payload: string, secret: string): string {
  return verifier.webhooks.generateTestHeaderString({ payload, secret });
}

/**
 * Remboursement total d'une commande chez Stripe. Toujours la même clé d'idempotence et les mêmes paramètres, que la
 * demande vienne de la garantie ou du back-office : deux demandes croisées obtiennent le même remboursement, jamais deux
 * (des paramètres différents sous la même clé feraient échouer la seconde). Un paiement déjà remboursé depuis le tableau
 * de bord Stripe n'est pas une erreur : null, la notification charge.refunded suit.
 */
export async function refundStripePayment(
  client: Stripe,
  order: { id: string; providerPaymentId: string },
  options: { timeout?: number; maxNetworkRetries?: number } = {},
): Promise<{ id: string; amount: number } | null> {
  try {
    const refund = await client.refunds.create(
      { payment_intent: order.providerPaymentId, metadata: { orderId: order.id } },
      { idempotencyKey: `refund-${order.id}`, ...options },
    );
    return { id: refund.id, amount: refund.amount };
  } catch (error) {
    if (error instanceof Stripe.errors.StripeError && error.code === 'charge_already_refunded') return null;
    throw error;
  }
}

/**
 * Session de paiement Stripe d'une commande qui vient d'être créée, enregistrée sur la commande pour reconnaître sa
 * notification. Si Stripe refuse ou ne répond pas, la commande est close (rien n'a pu être payé) et la personne reçoit
 * un message clair, au lieu d'une commande « en attente » à jamais.
 */
export async function openStripeCheckout(
  client: Stripe,
  orderId: string,
  params: Stripe.Checkout.SessionCreateParams,
): Promise<string> {
  let session: Stripe.Checkout.Session;
  try {
    session = await client.checkout.sessions.create(params, { idempotencyKey: `checkout-${orderId}` });
  } catch (error) {
    await closeOrder(orderId, 'FAILED');
    console.error(`Stripe : session de paiement impossible pour la commande ${orderId}`, error);
    throw new HttpError(503, 'payment_unavailable', 'Le paiement est momentanément indisponible. Réessayez dans quelques minutes : rien n’a été débité.');
  }
  await prisma.order.update({ where: { id: orderId }, data: { providerSessionId: session.id } });
  if (!session.url) throw new HttpError(503, 'payment_unavailable', 'Le paiement est momentanément indisponible. Réessayez dans quelques minutes.');
  return session.url;
}
