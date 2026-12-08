import { z } from 'zod';

const dayOfWeekSchema = z.number().int().min(0).max(6);

const timeSchema = z
  .string()
  .regex(
    /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/,
    'time must use the HH:mm or HH:mm:ss format.',
  )
  .transform((value) => (value.length === 5 ? `${value}:00` : value));

export const emailReminderCreateSchema = z.object({
  day_of_week: dayOfWeekSchema,
  time: timeSchema,
});
export type EmailReminderCreatePayload = z.infer<
  typeof emailReminderCreateSchema
>;

export const emailReminderPatchSchema = z
  .object({
    day_of_week: dayOfWeekSchema.optional(),
    time: timeSchema.optional(),
  })
  .refine(
    (value) => value.day_of_week !== undefined || value.time !== undefined,
    'At least one of day_of_week or time is required.',
  );
export type EmailReminderPatchPayload = z.infer<
  typeof emailReminderPatchSchema
>;
