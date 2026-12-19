// Limite d'envois par destinataire, en mémoire, pour les emails qu'une requête peut déclencher vers une adresse choisie
// par quelqu'un d'autre (mot de passe oublié, « vous avez déjà un compte », changement d'adresse). Sans elle, n'importe qui
// pourrait faire pleuvoir ces emails sur une boîte, et la réputation d'envoi du domaine en pâtirait.
// La limite par adresse IP ne suffit pas : il suffit de changer d'adresse IP. Au-delà de la limite, rien ne part, et la
// réponse ne change pas (elle ne doit pas révéler si l'adresse a un compte).
// Mémoire propre au processus : un redémarrage la vide, ce qui reste acceptable pour un frein anti-abus.

const sent = new Map<string, { windowMs: number; dates: number[] }>();
// Au-delà, les entrées dont toutes les dates sont sorties de leur période sont retirées : la table ne grossit pas sans fin.
const PRUNE_ABOVE = 10_000;

/** Vrai si un envoi de plus est permis pour `key` (et le compte), faux si `max` envois ont déjà eu lieu sur la période. */
export function allowSend(key: string, max: number, windowMs: number, now = Date.now()): boolean {
  if (sent.size > PRUNE_ABOVE) {
    for (const [entry, { windowMs: period, dates }] of sent) if (dates.every((date) => now - date >= period)) sent.delete(entry);
  }
  const recent = (sent.get(key)?.dates ?? []).filter((date) => now - date < windowMs);
  const allowed = recent.length < max;
  sent.set(key, { windowMs, dates: allowed ? [...recent, now] : recent });
  return allowed;
}
