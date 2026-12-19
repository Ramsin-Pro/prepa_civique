import { timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import type { RequestHandler } from 'express';
import { config } from '../config.js';

// Le site (Vercel) relaie les appels du navigateur et fait ses propres appels pendant le rendu : sans précaution,
// l'API verrait l'adresse de Vercel pour tout le monde, et les limites d'essais seraient partagées par tous les
// visiteurs. Le site joint donc un secret et l'adresse du visiteur. Sans le bon secret (appel direct à l'API),
// l'adresse vient du proxy de l'hébergeur (TRUST_PROXY), qu'on ne peut pas falsifier.
export const PROXY_SECRET_HEADER = 'x-repere-proxy';
export const CLIENT_IP_HEADER = 'x-repere-client-ip';

function sameSecret(received: string, expected: string): boolean {
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const clientIpFromTrustedProxy: RequestHandler = (req, _res, next) => {
  const secret = config.proxySecret;
  const received = req.get(PROXY_SECRET_HEADER);
  const ip = req.get(CLIENT_IP_HEADER)?.trim();
  // Seule une vraie adresse IPv4 ou IPv6 est reprise : elle sert de clé aux limites d'essais.
  if (secret && received && ip && isIP(ip) !== 0 && sameSecret(received, secret)) {
    // req.ip est un accesseur d'Express : une propriété propre à la requête le remplace pour les limiteurs.
    Object.defineProperty(req, 'ip', { value: ip, configurable: true });
  }
  next();
};
