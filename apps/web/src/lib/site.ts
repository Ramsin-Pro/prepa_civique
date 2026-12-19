/**
 * Nom de travail du site : décision n° 1 de docs/direction-artistique.md.
 * Le changer ici suffit à le changer partout.
 */
export const site = {
  name: 'Repère',
  tagline: 'Préparation à l’examen civique',
  description:
    'Entraînez-vous à l’examen civique : questions au format de l’examen, corrections expliquées simplement, sources indiquées. Plateforme indépendante.',
};

/**
 * Vendeur affiché sur les reçus de commande (E16). À compléter avec les mentions légales définitives
 * (voir content/pages/mentions-legales.md) avant la mise en ligne.
 */
export const seller = {
  name: 'RAMSIN (SAS)',
  address: '27 rue des Frères Lumière, 94260 Fresnes',
  registration: 'RCS Créteil 941 420 408 · SIRET 941 420 408 00010',
  vat: 'TVA intracommunautaire FR21 941 420 408',
};

/**
 * Hébergeurs, cités dans les mentions légales et sur la page « Qui sommes-nous ». Adresses relevées sur leurs pages
 * officielles le 21/11/2026 (politique de confidentialité de Vercel, avenant RGPD de Railway).
 */
export const hosts = {
  site: { name: 'Vercel Inc.', address: '440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis', contact: 'privacy@vercel.com', region: 'Paris (France)' },
  api: { name: 'Railway Corporation', address: '548 Market St PMB 68956, San Francisco, CA 94104, États-Unis', contact: 'privacy@railway.com' },
};
