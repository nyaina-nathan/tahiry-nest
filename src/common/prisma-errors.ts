import { Prisma } from '../generated/prisma/client.js';

/** `true` when PostgreSQL rejected a write with a unique constraint (Prisma P2002). */
export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}
