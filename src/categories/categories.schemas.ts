import { z } from 'zod';

const categoryTypeSchema = z.enum(['EXPENSE', 'INCOME']);
const categoryNameSchema = z.string().trim().min(1).max(255);

export const categoryListQuerySchema = z.object({
  cat_type: categoryTypeSchema.optional(),
});
export type CategoryListQuery = z.infer<typeof categoryListQuerySchema>;

export const categoryCreateSchema = z.object({
  cat_type: categoryTypeSchema.optional(),
  cat_name: categoryNameSchema,
});
export type CategoryCreatePayload = z.infer<typeof categoryCreateSchema>;

export const categoryPatchSchema = z
  .object({
    cat_type: categoryTypeSchema.optional(),
    cat_name: categoryNameSchema.optional(),
  })
  .refine(
    (value) => value.cat_type !== undefined || value.cat_name !== undefined,
    'At least one of cat_type or cat_name is required.',
  );
export type CategoryPatchPayload = z.infer<typeof categoryPatchSchema>;
