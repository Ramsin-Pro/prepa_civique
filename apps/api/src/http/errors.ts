/** Erreur métier renvoyée telle quelle au client : le message est affichable à l'utilisateur. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (message = 'Ressource introuvable.') => new HttpError(404, 'not_found', message);

/**
 * Réservé aux comptes : essai sans compte terminé, examen blanc, révision à l'écoute. Le site affiche alors l'invitation
 * à créer un compte gratuit. Refusé avant de commencer, jamais au milieu d'une action déjà permise.
 */
export const accountRequired = (message = 'Créez votre compte gratuit pour continuer. Vos réponses sont gardées.') =>
  new HttpError(403, 'account_required', message);
