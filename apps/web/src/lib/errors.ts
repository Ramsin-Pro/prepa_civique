// Messages affichés quand une demande au serveur n'aboutit pas. Des phrases courtes, compréhensibles au niveau A2,
// qui disent quoi faire : jamais un code ni un message technique.

export const SERVICE_UNAVAILABLE = 'Le service ne répond pas pour le moment. Réessayez dans un instant.';
/** L'appareil n'a plus de réseau (navigator.onLine à faux). */
export const OFFLINE = 'Pas de connexion internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez.';
/** La demande est partie mais aucune réponse n'est arrivée (réseau coupé en route, proxy injoignable). */
export const CONNECTION_LOST = 'La connexion a été coupée. Vérifiez votre connexion internet, puis réessayez.';
/** Aucune réponse dans le délai maximum : réseau mobile très lent. */
export const TIMEOUT = 'La connexion est trop lente. Réessayez dans un instant.';
export const SESSION_EXPIRED = 'Votre session a expiré. Reconnectez-vous pour continuer.';
export const TOO_MANY_REQUESTS = 'Trop de demandes en peu de temps. Attendez une minute, puis réessayez.';
export const NOT_FOUND = 'Cette page n’existe pas ou n’est plus disponible.';

/** Message lisible renvoyé par l'API ({ error: { message } }), ou un message générique. */
export async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    const message = (body as { error?: { message?: unknown } })?.error?.message;
    if (typeof message === 'string') return message;
  } catch {
    // corps absent ou illisible (page HTML d'un proxy, réponse coupée)
  }
  return SERVICE_UNAVAILABLE;
}
