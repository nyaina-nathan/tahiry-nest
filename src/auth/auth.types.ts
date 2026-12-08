import type { Prisma } from '../generated/prisma/client.js';

/** Columns safe to expose: never includes `passwordHash`. */
export const publicUserSelect = {
  id: true,
  username: true,
  email: true,
  currency: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type UserRecord = Prisma.UserGetPayload<{
  select: typeof publicUserSelect;
}>;

export type UserWithPassword = UserRecord & { passwordHash: string };

/** The `User` response shape from `docs/api/api.yaml`. */
export type PublicUser = {
  id: string;
  username: string;
  email: string;
  currency: string;
  created_at: Date | null;
};

export type AuthResponse = {
  user: PublicUser;
  token: string;
};

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    currency: user.currency,
    created_at: user.createdAt,
  };
}
