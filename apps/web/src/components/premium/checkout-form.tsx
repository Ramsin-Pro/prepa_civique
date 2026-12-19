'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { buttonClasses } from '@/components/button';
import { Checkbox, FormAlert } from '@/components/form';
import { NavIcon } from '@/components/nav-icons';
import { formatPrice, frenchDateFormat } from '@/lib/labels';
import { usePaymentStart } from '@/lib/payment';
import type { Guarantee, Me, PaymentProvider, Plan } from '@/lib/types';

const price = (plan: Plan) => formatPrice(plan.priceCents, plan.currency);
const dateFormat = frenchDateFormat({ day: 'numeric', month: 'long', year: 'numeric' });

/** Fin de l'accès si la personne paie maintenant : un pass en cours est prolongé, pas remplacé. */
function endDate(plan: Plan, me: Me) {
  const now = Date.now();
  const until = me.premium.until ? new Date(me.premium.until).getTime() : 0;
  return new Date(Math.max(now, until) + plan.durationDays * 24 * 60 * 60 * 1000);
}

/**
 * Garantie « satisfait ou remboursé » (décision n° 33), bien visible avant de payer, avec ses conditions. Pour un compte
 * déjà remboursé une fois, le formulaire dit franchement que ce nouvel achat n'en bénéficie pas.
 */
function GuaranteeNotice({ guarantee }: { guarantee: Guarantee }) {
  if (!guarantee.available) {
    return (
      <FormAlert tone="info">
        <p className="font-bold">La garantie « satisfait ou remboursé » ne s’applique pas à ce nouvel achat.</p>
        <p className="mt-1 text-petit">Vous avez déjà été remboursé une fois : cette garantie ne vaut qu’une fois par personne.</p>
      </FormAlert>
    );
  }
  return (
    <div className="flex items-start gap-3 rounded-carte border-2 border-sapin-100 bg-sapin-50 p-4">
      <span className="grid size-10 flex-none place-items-center rounded-full bg-white text-sapin-700">
        <NavIcon name="refund" className="size-5" />
      </span>
      <div>
        <p className="font-bold">Satisfait ou remboursé pendant {guarantee.days} jours</p>
        <p className="mt-1 text-petit">
          Sur simple demande depuis votre compte, sans donner de raison. Votre accès Premium s’arrête dès la demande. Une seule fois par
          personne.
        </p>
      </div>
    </div>
  );
}

/**
 * Achat du pass (E15) : récapitulatif, acceptation des CGV et accord pour l'accès immédiat recueillis avant
 * le paiement, puis paiement chez le prestataire. L'accès n'est ouvert qu'après la confirmation du paiement.
 * La renonciation au délai légal de rétractation reste demandée (article L221-28 13°) ; la garantie de 7 jours s'y ajoute.
 */
export function CheckoutForm({ plan, me, provider, guarantee }: { plan: Plan; me: Me | null; provider: PaymentProvider; guarantee: Guarantee }) {
  const [salesTerms, setSalesTerms] = useState(false);
  const [waiver, setWaiver] = useState(false);
  const checkout = usePaymentStart('/api/checkout');
  const { sending, error, fields } = checkout;

  if (provider === 'none') {
    return <FormAlert tone="info">Le paiement n’est pas encore ouvert. Revenez bientôt.</FormAlert>;
  }

  if (!me) {
    return (
      <div className="grid gap-3">
        <GuaranteeNotice guarantee={guarantee} />
        <p className="text-petit text-encre-doux">Un compte est nécessaire pour retrouver votre accès sur tous vos appareils.</p>
        <Link href="/inscription?suite=/tarifs" className={buttonClasses('primary', 'w-full')}>
          Créer mon compte pour continuer
        </Link>
        <Link href="/connexion?suite=/tarifs" className={buttonClasses('quiet', 'justify-center')}>
          J’ai déjà un compte
        </Link>
        {provider === 'stripe' && (
          <p className="text-center text-petit text-encre-doux">
            Paiement sécurisé par Stripe, par carte bancaire, Apple Pay ou Google Pay : nous ne voyons jamais votre numéro de carte.
          </p>
        )}
      </div>
    );
  }

  if (!me.emailVerified) {
    return <FormAlert tone="info">Confirmez d’abord votre adresse email avec le lien reçu, puis revenez sur cette page.</FormAlert>;
  }

  async function pay(event: FormEvent) {
    event.preventDefault();
    if (sending) return;
    checkout.setError(null);
    const missing: Record<string, string> = {};
    if (!salesTerms) missing.salesTermsAccepted = 'Acceptez les conditions générales de vente pour continuer.';
    if (!waiver) missing.waiverAccepted = 'Cochez cette case pour accéder tout de suite au Premium.';
    checkout.setFields(missing);
    if (Object.keys(missing).length > 0) return;
    await checkout.start({ planCode: plan.code, salesTermsAccepted: true, waiverAccepted: true });
  }

  return (
    <form method="post" onSubmit={pay} noValidate className="grid gap-4">
      {me.premium.active && me.premium.until && (
        <FormAlert tone="success">
          Votre accès Premium est actif jusqu’au {dateFormat.format(new Date(me.premium.until))}. Un nouveau pass s’ajoute à la suite de
          cette date.
        </FormAlert>
      )}
      {error && <FormAlert reveal>{error}</FormAlert>}
      <GuaranteeNotice guarantee={guarantee} />
      <Checkbox checked={salesTerms} onChange={(event) => setSalesTerms(event.target.checked)} error={fields.salesTermsAccepted}>
        J’accepte les{' '}
        <Link href="/cgv" target="_blank" className="text-sapin-700 underline underline-offset-4">
          conditions générales de vente
        </Link>
        .
      </Checkbox>
      <Checkbox checked={waiver} onChange={(event) => setWaiver(event.target.checked)} error={fields.waiverAccepted}>
        Je veux accéder tout de suite au Premium. Je renonce au délai légal de rétractation de 14 jours.
        {guarantee.available && ` La garantie Repère reste valable : remboursé sur simple demande pendant ${guarantee.days} jours.`}
      </Checkbox>
      <p className="text-petit">
        Si vous payez aujourd’hui, votre accès Premium ira jusqu’au <strong>{dateFormat.format(endDate(plan, me))}</strong>, sans
        renouvellement automatique.
      </p>
      <button type="submit" disabled={sending} className={buttonClasses('primary', 'w-full')}>
        {sending ? 'Redirection vers le paiement…' : `Payer ${price(plan)} TTC`}
      </button>
      <p className="text-center text-petit text-encre-doux">
        {provider === 'stripe'
          ? 'Paiement sécurisé par Stripe : carte bancaire, Apple Pay ou Google Pay. Nous ne voyons jamais votre numéro de carte.'
          : 'Développement : paiement simulé, aucun argent n’est échangé.'}
      </p>
    </form>
  );
}
