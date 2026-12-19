import type Stripe from 'stripe';
import { config } from '../config.js';
import { prisma } from '../db.js';
import { closeOrder } from './fulfillment.js';
import { openStripeCheckout } from './stripe.js';

// Début d'un paiement (pass individuel ou pack de structure), commun aux deux routes de commande.

// Une commande en attente reste réutilisable une heure (une session Stripe vit 24 heures).
const REUSE_WITHIN_MS = 60 * 60 * 1000;

export type NewOrder = {
  userId: string;
  planId: number;
  amountCents: number;
  currency: string;
  organizationId?: string | null;
  /** Accès immédiat et renonciation au droit de rétractation : pass individuels seulement. */
  waiverAccepted?: boolean;
};

type Started = { orderId: string; url: string; reused: boolean };

/**
 * Commande à payer et adresse de paiement. Si la même personne a déjà commencé, depuis moins d'une heure, le paiement de
 * la même formule au même prix (réponse perdue, page rechargée, retour arrière), sa commande en attente est reprise avec
 * sa session Stripe encore ouverte : pas de seconde commande ni de seconde session. Les accords (CGV, accès immédiat)
 * sont alors notés à nouveau, à leur date. Une session expirée clôt la commande et une nouvelle est créée ; une session
 * déjà payée renvoie vers la page de confirmation, qui attend la notification de Stripe.
 *
 * `client` : null pour le paiement simulé du développement.
 */
export async function startCheckout(
  data: NewOrder,
  client: Stripe | null,
  sessionParams: (orderId: string) => Stripe.Checkout.SessionCreateParams,
): Promise<Started> {
  const { order, reused } = await orderToPay(data);
  if (!client) return { orderId: order.id, url: `/paiement/simulation?commande=${order.id}`, reused };

  if (order.providerSessionId) {
    const session = await client.checkout.sessions.retrieve(order.providerSessionId);
    if (session.status === 'open' && session.url) return { orderId: order.id, url: session.url, reused };
    if (session.status === 'complete') {
      return { orderId: order.id, url: `${config.publicUrl}/paiement/confirmation?commande=${order.id}`, reused };
    }
    // Session expirée : la commande ne peut plus être payée (la notification checkout.session.expired l'aurait close).
    await closeOrder(order.id, 'EXPIRED');
    return startCheckout(data, client, sessionParams);
  }
  return { orderId: order.id, url: await openStripeCheckout(client, order.id, sessionParams(order.id)), reused };
}

/**
 * Commande en attente reprise, ou nouvelle commande. Un verrou par compte, le temps de ce choix, fait que deux demandes
 * qui se suivent de près voient la même commande. Seule une commande qui a déjà sa session Stripe (ou une commande du
 * paiement simulé) est reprise : une session en cours de création, ou refusée par Stripe (commande alors close), ne l'est
 * pas.
 */
async function orderToPay(data: NewOrder) {
  const now = new Date();
  const acceptance = {
    salesTermsVersion: config.salesTermsVersion,
    salesTermsAcceptedAt: now,
    ...(data.waiverAccepted ? { waiverAcceptedAt: now } : {}),
  };
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commande:${data.userId}`}))`;
    const pending = await tx.order.findFirst({
      where: {
        userId: data.userId,
        planId: data.planId,
        organizationId: data.organizationId ?? null,
        amountCents: data.amountCents,
        currency: data.currency,
        provider: config.paymentProvider,
        status: 'PENDING',
        createdAt: { gt: new Date(now.getTime() - REUSE_WITHIN_MS) },
        ...(config.paymentProvider === 'stripe' ? { providerSessionId: { not: null } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, providerSessionId: true },
    });
    if (pending) {
      await tx.order.update({ where: { id: pending.id }, data: acceptance });
      return { order: pending, reused: true };
    }
    const order = await tx.order.create({
      data: {
        userId: data.userId,
        planId: data.planId,
        organizationId: data.organizationId ?? null,
        amountCents: data.amountCents,
        currency: data.currency,
        provider: config.paymentProvider,
        ...acceptance,
      },
      select: { id: true, providerSessionId: true },
    });
    return { order, reused: false };
  });
}
