import { z } from 'zod';

const movementTypeSchema = z.enum(['EXPENSE', 'INCOME', 'TRANSFERT']);
const writableMovementTypeSchema = z.enum(['EXPENSE', 'INCOME']);

const amountSchema = z
  .string()
  .regex(
    /^-?\d{1,8}(\.\d{1,2})?$/,
    'Amount must have up to 8 integer and 2 fractional digits.',
  );

const titleSchema = z.string().trim().min(1).max(255);
const dateSchema = z.iso.date();
const dateTimeSchema = z.iso.datetime({ offset: true });

export const movementListQuerySchema = z.object({
  movement_type: movementTypeSchema.optional(),
  id_category: z.uuid().optional(),
  id_account: z.uuid().optional(),
  logged_for_from: dateSchema.optional(),
  logged_for_to: dateSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(25),
});
export type MovementListQuery = z.infer<typeof movementListQuerySchema>;

export const movementCreateSchema = z.object({
  id_category: z.uuid().nullable().optional(),
  id_account: z.uuid().nullable().optional(),
  // TRANSFERT is created through POST /api/transfer, not through movements.
  movement_type: writableMovementTypeSchema.optional(),
  title: titleSchema,
  description: z.string().nullable().optional(),
  amount: amountSchema,
  logged_for: dateSchema.nullable().optional(),
  logged_at: dateTimeSchema.nullable().optional(),
});
export type MovementCreatePayload = z.infer<typeof movementCreateSchema>;

export const movementPatchSchema = z
  .object({
    id_category: z.uuid().nullable().optional(),
    movement_type: writableMovementTypeSchema.optional(),
    title: titleSchema.optional(),
    description: z.string().nullable().optional(),
    amount: amountSchema.optional(),
    logged_for: dateSchema.nullable().optional(),
    logged_at: dateTimeSchema.nullable().optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    'At least one field is required.',
  );
export type MovementPatchPayload = z.infer<typeof movementPatchSchema>;
