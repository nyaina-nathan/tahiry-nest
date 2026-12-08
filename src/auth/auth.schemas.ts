import { z } from 'zod';

const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(255));
const passwordSchema = z.string().min(8).max(72);
const usernameSchema = z.string().trim().min(1).max(255);
const currencySchema = z.string().trim().min(1).max(20);
const resetTokenSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, 'Reset token is invalid.');

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  currency: currencySchema,
});
export type RegisterPayload = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string(),
});
export type LoginPayload = z.infer<typeof loginSchema>;

export const passwordResetSchema = z.strictObject({
  email: emailSchema,
});
export type PasswordResetPayload = z.infer<typeof passwordResetSchema>;

export const passwordResetChangeSchema = z.strictObject({
  token: resetTokenSchema,
  newPassword: passwordSchema,
});
export type PasswordResetChangePayload = z.infer<
  typeof passwordResetChangeSchema
>;

export const emailChangeSchema = z.strictObject({
  newEmail: emailSchema,
  currentPassword: passwordSchema,
});
export type EmailChangePayload = z.infer<typeof emailChangeSchema>;

export const userPatchSchema = z
  .strictObject({
    username: usernameSchema.optional(),
    currency: currencySchema.optional(),
  })
  .refine(
    (value) => value.username !== undefined || value.currency !== undefined,
    'At least one of username or currency is required.',
  );
export type UserPatchPayload = z.infer<typeof userPatchSchema>;
