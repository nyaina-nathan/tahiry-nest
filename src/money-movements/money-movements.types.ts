import type { Prisma } from '../generated/prisma/client.js';

export type MovementType = 'EXPENSE' | 'INCOME' | 'TRANSFERT';

export const movementSelect = {
  id: true,
  idUser: true,
  idCategory: true,
  idAccount: true,
  idAccountSource: true,
  movementType: true,
  title: true,
  description: true,
  amount: true,
  loggedFor: true,
  loggedAt: true,
} satisfies Prisma.MoneyMovementSelect;

export type MovementRecord = Prisma.MoneyMovementGetPayload<{
  select: typeof movementSelect;
}>;

/** The `MoneyMovement` response shape from `docs/api/api.yaml`. */
export type PublicMovement = {
  id: string;
  id_user: string;
  id_category: string | null;
  movement_type: MovementType;
  id_account: string | null;
  id_account_source: string | null;
  title: string;
  description: string | null;
  amount: string;
  logged_for: string | null;
  logged_at: string | null;
};

export type MovementPage = {
  items: PublicMovement[];
  page: number;
  page_size: number;
  total: number;
};

export function toPublicMovement(movement: MovementRecord): PublicMovement {
  return {
    id: movement.id,
    id_user: movement.idUser,
    id_category: movement.idCategory,
    movement_type: movement.movementType as MovementType,
    id_account: movement.idAccount,
    id_account_source: movement.idAccountSource,
    title: movement.title,
    description: movement.description,
    amount: movement.amount.toFixed(2),
    logged_for: movement.loggedFor
      ? movement.loggedFor.toISOString().slice(0, 10)
      : null,
    logged_at: movement.loggedAt ? movement.loggedAt.toISOString() : null,
  };
}
