import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueConstraintError } from '../common/prisma-errors.js';
import { EmailRemindersRepository } from './email-reminders.repository.js';
import type {
  EmailReminderCreatePayload,
  EmailReminderPatchPayload,
} from './email-reminders.schemas.js';
import {
  toPublicEmailReminder,
  type PublicEmailReminder,
} from './email-reminders.types.js';

@Injectable()
export class EmailRemindersService {
  constructor(private readonly reminders: EmailRemindersRepository) {}

  async get(userId: string): Promise<PublicEmailReminder> {
    const reminder = await this.reminders.findByUserId(userId);

    if (!reminder) {
      throw notFound();
    }

    return toPublicEmailReminder(reminder);
  }

  async create(
    userId: string,
    payload: EmailReminderCreatePayload,
  ): Promise<PublicEmailReminder> {
    const existing = await this.reminders.findByUserId(userId);

    if (existing) {
      throw conflict();
    }

    try {
      const reminder = await this.reminders.create(
        userId,
        payload.day_of_week,
        toTime(payload.time),
      );

      return toPublicEmailReminder(reminder);
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw conflict();
      }

      throw error;
    }
  }

  async update(
    userId: string,
    payload: EmailReminderPatchPayload,
  ): Promise<PublicEmailReminder> {
    const reminder = await this.reminders.update(userId, {
      ...(payload.day_of_week !== undefined
        ? { dayOfWeek: payload.day_of_week }
        : {}),
      ...(payload.time !== undefined ? { time: toTime(payload.time) } : {}),
    });

    if (!reminder) {
      throw notFound();
    }

    return toPublicEmailReminder(reminder);
  }

  async remove(userId: string): Promise<void> {
    const deleted = await this.reminders.delete(userId);

    if (!deleted) {
      throw notFound();
    }
  }
}

/** The SQL `time` column round-trips through a DateTime with a fake date. */
function toTime(value: string): Date {
  return new Date(`1970-01-01T${value}Z`);
}

function notFound(): NotFoundException {
  return new NotFoundException('Email reminder not found.');
}

function conflict(): ConflictException {
  return new ConflictException(
    'An email reminder already exists for this user.',
  );
}
