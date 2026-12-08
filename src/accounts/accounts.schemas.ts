import { z } from 'zod';

const accountNameSchema = z.string().trim().min(1).max(50);

export const accountCreateSchema = z.object({
  name: accountNameSchema,
});
export type AccountCreatePayload = z.infer<typeof accountCreateSchema>;

// `name` is the only patchable field, so the spec's `minProperties: 1` makes
// it required in practice; an empty body is a validation error.
export const accountPatchSchema = z.object({
  name: accountNameSchema,
});
export type AccountPatchPayload = z.infer<typeof accountPatchSchema>;
