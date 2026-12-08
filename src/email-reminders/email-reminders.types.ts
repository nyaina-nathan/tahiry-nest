import type { Prisma } from '../generated/prisma/client.js';

export const emailReminderSelect = {
  id: true,
  idUser: true,
  dayOfWeek: true,
  time: true,
} satisfies Prisma.WeeklyReminderSelect;

export type WeeklyReminderRecord = Prisma.WeeklyReminderGetPayload<{
  select: typeof emailReminderSelect;
}>;

/** The `EmailReminder` response shape from `docs/api/api.yaml`. */
export type PublicEmailReminder = {
  id: string;
  id_user: string;
  day_of_week: number;
  time: string;
};

export function toPublicEmailReminder(
  reminder: WeeklyReminderRecord,
): PublicEmailReminder {
  return {
    id: reminder.id,
    id_user: reminder.idUser,
    day_of_week: reminder.dayOfWeek,
    time: reminder.time.toISOString().slice(11, 19),
  };
}
