import type { Prisma } from '../generated/prisma/client.js';

export const accountSelect = {
  id: true,
  idUser: true,
  name: true,
  createdAt: true,
} satisfies Prisma.AccountSelect;

export type AccountRecord = Prisma.AccountGetPayload<{
  select: typeof accountSelect;
}>;

/** The `Account` response shape from `docs/api/api.yaml`. */
export type PublicAccount = {
  id: string;
  id_user: string;
  name: string;
  created_at: Date | null;
};

export function toPublicAccount(account: AccountRecord): PublicAccount {
  return {
    id: account.id,
    id_user: account.idUser,
    name: account.name,
    created_at: account.createdAt,
  };
}
