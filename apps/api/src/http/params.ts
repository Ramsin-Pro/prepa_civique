import { z } from 'zod';

// Identifiant entier de la base (int4) : au-delà, PostgreSQL refuserait la valeur avec une erreur technique.
export const idParam = z.coerce.number().int().positive().max(2_147_483_647);
export const uuidParam = z.uuid();
