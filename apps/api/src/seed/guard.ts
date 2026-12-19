// Garde-fou du chargement des données (npm run db:seed). Le chargement crée aussi, hors production, des comptes de
// démonstration au mot de passe connu (super-administrateur, apprenant Premium) et une structure aux places gratuites :
// ils ne doivent jamais arriver dans la base de production, même si quelqu'un lance le chargement depuis son poste
// avec l'adresse de cette base (NODE_ENV y vaut alors « development »).

/** Hôtes d'une base locale : le poste, ou le conteneur « db » de docker-compose. */
const LOCAL_DATABASE_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]', 'db', 'postgres', 'host.docker.internal']);

export function isLocalDatabase(databaseUrl: string | undefined): boolean {
  if (!databaseUrl) return false;
  try {
    return LOCAL_DATABASE_HOSTS.has(new URL(databaseUrl).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export type SeedTarget =
  | { allowed: false; reason: string }
  | {
      allowed: true;
      /** Comptes et structure de démonstration : seulement en développement, sur une base locale. */
      demoData: boolean;
    };

/**
 * Le chargement vise-t-il une base de production ? Oui si NODE_ENV=production, ou si la base n'est pas locale.
 * Il faut alors --allow-production, et les données de démonstration ne sont jamais créées.
 */
export function seedTarget({ nodeEnv, databaseUrl, argv }: { nodeEnv: string | undefined; databaseUrl: string | undefined; argv: readonly string[] }): SeedTarget {
  const production = nodeEnv === 'production';
  const local = isLocalDatabase(databaseUrl);
  if ((production || !local) && !argv.includes('--allow-production')) {
    return {
      allowed: false,
      reason: production
        ? 'Refusé : NODE_ENV=production. Ajoutez --allow-production pour charger les données.'
        : 'Refusé : la base de DATABASE_URL n’est pas locale (production ?). Ajoutez --allow-production pour charger les contenus, sans comptes de démonstration.',
    };
  }
  return { allowed: true, demoData: !production && local };
}
