import { site } from '@/lib/site';

// Données de l'offre associations partagées par la page Associations et par sa présentation à imprimer.

/** Au-delà des packs en ligne : tarif sur devis (décision n° 23 de docs/direction-artistique.md). */
export const LARGE_ORDER = { seats: 250, perPersonCents: 500 };

/**
 * Interlocuteur nommé pour les structures (audit du 21/11/2026, P1-4), donné par l'éditeur. Pas de numéro de
 * téléphone : les demandes passent par email ou par le formulaire de la page Associations.
 */
export const organizationContact = {
  name: 'Oumar Sidibe',
  company: 'RAMSIN',
  role: 'président de RAMSIN',
  email: 'contact@ramsin.fr',
};

/** Lien d'écriture, avec un objet prérempli pour que la demande soit reconnue tout de suite. */
export const contactMailto = `mailto:${organizationContact.email}?subject=${encodeURIComponent(`${site.name} pour notre structure`)}`;
