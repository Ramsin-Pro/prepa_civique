'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { buttonClasses } from '@/components/button';
import { FormAlert } from '@/components/form';
import { RequestError, errorMessage, send } from '@/lib/client';
import { formatPrice, frenchDateFormat } from '@/lib/labels';
import { isNetworkError } from '@/lib/payment';
import type { GuaranteeStatus, OrderStatus } from '@/lib/types';

// Heure de Paris des deux côtés (serveur et navigateur) : la date limite s'affiche pareil au rendu et après.
const deadlineFormat = frenchDateFormat({ day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });

type Props = GuaranteeStatus & {
  orderId: string;
  status: OrderStatus;
  /** Montant affiché dans la question de confirmation (« 14 € »). */
  amount: string;
  /** Sur le reçu : encadré complet. Dans la liste des achats : une ligne et un bouton. */
  variant?: 'receipt' | 'list';
};

/**
 * Garantie « satisfait ou remboursé » (décision n° 33) : bouton tant que la demande est possible, confirmation qui dit
 * clairement ce qui va se passer, puis message de succès. Le composant reste affiché après la demande : son message
 * survit au rafraîchissement de la page, qui met à jour le statut de la commande et l'accès Premium.
 */
export function RefundRequest({ orderId, status, refundableUntil, refundBlockedReason, amount, variant = 'receipt' }: Props) {
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'confirm' | 'sending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [refunded, setRefunded] = useState<string | null>(null);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const inFlight = useRef(false);

  // La confirmation prend le focus : un lecteur d'écran la lit tout de suite.
  useEffect(() => {
    if (step === 'confirm') heading.current?.focus();
  }, [step]);

  async function confirm() {
    // Un seul envoi, même si le bouton est touché deux fois avant le nouveau rendu.
    if (inFlight.current) return;
    inFlight.current = true;
    setStep('sending');
    setError(null);
    try {
      // Montant réellement remboursé, écrit comme partout sur le site (« 14 € »).
      const result = await send<{ amountCents: number; currency: string }>('POST', `/api/account/orders/${encodeURIComponent(orderId)}/refund`);
      setRefunded(formatPrice(result.amountCents, result.currency));
      setStep('done');
      router.refresh();
    } catch (caught) {
      inFlight.current = false;
      // Coupure : la demande a pu arriver ou non. Réessayer est sans risque, l'API ne rembourse jamais deux fois une
      // commande (statut vérifié et clé d'idempotence chez Stripe) : un second envoi répond « déjà remboursée ».
      setError(
        isNetworkError(caught)
          ? 'La connexion a été perdue : nous ne savons pas si votre demande est arrivée. Vérifiez votre connexion, puis réessayez. Vous ne serez jamais remboursé deux fois.'
          : errorMessage(caught),
      );
      setStep('confirm');
      // Délai passé ou commande déjà remboursée pendant que la page était ouverte : la page se met à jour.
      if (caught instanceof RequestError && caught.status === 409) router.refresh();
    }
  }

  if (step === 'done') {
    return (
      <div className={variant === 'list' ? 'mt-3 w-full' : 'mt-6'}>
        <FormAlert tone="success" reveal>
          <p className="font-bold">Votre demande de remboursement est enregistrée.</p>
          <p className="mt-1">
            Nous vous remboursons {refunded ?? amount} sur le moyen de paiement utilisé. Selon votre banque, l’argent arrive en général sous 5
            à 10 jours ouvrés. Votre accès Premium lié à cette commande est arrêté. Un email de confirmation vous a été envoyé.
          </p>
        </FormAlert>
      </div>
    );
  }

  if (status === 'REFUNDED') {
    return variant === 'receipt' ? (
      <p className="mt-6 rounded-carte bg-papier p-4 text-petit">
        Cette commande est remboursée. L’argent revient sur le moyen de paiement utilisé : selon votre banque, comptez quelques jours. L’accès
        Premium lié à cette commande est arrêté.
      </p>
    ) : null;
  }

  if (!refundableUntil) {
    if (variant !== 'receipt') return null;
    if (refundBlockedReason === 'guarantee_already_used') {
      return (
        <p className="mt-6 text-petit text-encre-doux">
          La garantie « satisfait ou remboursé » a déjà été utilisée sur ce compte : elle ne vaut qu’une fois par personne.
        </p>
      );
    }
    if (refundBlockedReason === 'window_closed') {
      return <p className="mt-6 text-petit text-encre-doux">Le délai de la garantie « satisfait ou remboursé » est passé pour cette commande.</p>;
    }
    return null;
  }

  const deadline = deadlineFormat.format(new Date(refundableUntil));
  const confirmation = (step === 'confirm' || step === 'sending') && (
    <div role="group" aria-labelledby={headingId} className="mt-4 rounded-carte border-2 border-brique-200 bg-white p-4">
      <h3 id={headingId} ref={heading} tabIndex={-1} className="text-[1.125rem] font-bold outline-none">
        Demander le remboursement de {amount} ?
      </h3>
      <ul className="mt-2 grid list-disc gap-1 pl-5">
        <li>Votre accès Premium s’arrête tout de suite.</li>
        <li>Le remboursement arrive sous quelques jours, selon votre banque.</li>
        <li>Vous ne pourrez plus utiliser cette garantie.</li>
      </ul>
      {error && (
        <div className="mt-3">
          <FormAlert>{error}</FormAlert>
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void confirm()}
          disabled={step === 'sending'}
          className={buttonClasses('primary', 'w-full sm:w-auto')}
        >
          {step === 'sending' ? 'Envoi de la demande…' : 'Oui, me faire rembourser'}
        </button>
        <button type="button" onClick={() => setStep('idle')} disabled={step === 'sending'} className={buttonClasses('secondary', 'w-full sm:w-auto')}>
          Non, garder mon Premium
        </button>
      </div>
    </div>
  );

  if (variant === 'list') {
    return (
      <div className="mt-2 w-full">
        <p className="text-petit">
          Satisfait ou remboursé : vous pouvez demander le remboursement jusqu’au <strong>{deadline}</strong>. Votre accès Premium s’arrête
          dès la demande. Une seule fois par personne.
        </p>
        {step === 'idle' && (
          <button type="button" onClick={() => setStep('confirm')} className={buttonClasses('secondary', 'mt-2 min-h-11 text-petit')}>
            Demander le remboursement
          </button>
        )}
        {confirmation}
      </div>
    );
  }

  return (
    <section aria-label="Garantie satisfait ou remboursé" className="mt-6 rounded-carte bg-papier p-4 print:hidden">
      <p className="font-bold">Le Premium ne vous convient pas ?</p>
      <p className="mt-1 text-petit">
        Vous pouvez demander le remboursement jusqu’au <strong>{deadline}</strong>, sans donner de raison. Votre accès Premium s’arrête dès
        la demande. Cette garantie ne vaut qu’une fois par personne.
      </p>
      {step === 'idle' && (
        <button type="button" onClick={() => setStep('confirm')} className={buttonClasses('secondary', 'mt-3 w-full sm:w-auto')}>
          Demander le remboursement
        </button>
      )}
      {confirmation}
    </section>
  );
}
