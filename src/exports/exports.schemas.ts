import { z } from 'zod';

const dateSchema = z.iso.date();

// The request body is optional, so an absent body is treated as `{}`.
export const exportSchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
  })
  .refine(
    (value) =>
      value.from === undefined ||
      value.to === undefined ||
      value.from <= value.to,
    'from cannot be after to.',
  )
  .optional()
  .transform((value) => value ?? {});
export type ExportPayload = z.infer<typeof exportSchema>;
