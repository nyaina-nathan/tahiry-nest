import { z } from 'zod';

const amountSchema = z
  .string()
  .regex(
    /^\d{1,8}(\.\d{1,2})?$/,
    'Amount must be a positive decimal with up to 8 integer and 2 fractional digits.',
  )
  .refine((value) => Number(value) > 0, 'Amount must be greater than 0.');

const titleSchema = z.string().trim().min(1).max(255);
const dateSchema = z.iso.date();
const dateTimeSchema = z.iso.datetime({ offset: true });

export const transferSchema = z
  .object({
    id_account_source: z.uuid(),
    id_account: z.uuid(),
    amount: amountSchema,
    title: titleSchema.optional(),
    description: z.string().nullable().optional(),
    logged_for: dateSchema.nullable().optional(),
    logged_at: dateTimeSchema.nullable().optional(),
  })
  .refine(
    (value) =>
      value.id_account_source.toLowerCase() !== value.id_account.toLowerCase(),
    {
      message: 'Source and destination accounts must be different.',
      path: ['id_account'],
    },
  );
export type TransferPayload = z.infer<typeof transferSchema>;
