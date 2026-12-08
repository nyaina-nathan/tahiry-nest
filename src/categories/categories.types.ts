import type { Prisma } from '../generated/prisma/client.js';

/** The values allowed by the `categories.cat_type` check constraint. */
export type CategoryType = 'EXPENSE' | 'INCOME';

export const categorySelect = {
  id: true,
  idUser: true,
  catType: true,
  catName: true,
} satisfies Prisma.CategorySelect;

export type CategoryRecord = Prisma.CategoryGetPayload<{
  select: typeof categorySelect;
}>;

/** The `Category` response shape from `docs/api/api.yaml`. */
export type PublicCategory = {
  id: string;
  id_user: string;
  cat_type: CategoryType;
  cat_name: string;
};

export function toPublicCategory(category: CategoryRecord): PublicCategory {
  return {
    id: category.id,
    id_user: category.idUser,
    cat_type: category.catType as CategoryType,
    cat_name: category.catName,
  };
}
