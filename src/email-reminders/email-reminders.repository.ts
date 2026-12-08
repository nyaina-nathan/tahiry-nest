import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  emailReminderSelect,
  type WeeklyReminderRecord,
} from './email-reminders.types.js';

export type EmailReminderUpdateData = {
  dayOfWeek?: number;
  time?: Date;
};

@Injectable()
export class EmailRemindersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findByUserId(idUser: string): Promise<WeeklyReminderRecord | null> {
    return this.prisma.weeklyReminder.findUnique({
      where: { idUser },
      select: emailReminderSelect,
    });
  }

  create(
    idUser: string,
    dayOfWeek: number,
    time: Date,
  ): Promise<WeeklyReminderRecord> {
    return this.prisma.weeklyReminder.create({
      data: { idUser, dayOfWeek, time },
      select: emailReminderSelect,
    });
  }

  async update(
    idUser: string,
    data: EmailReminderUpdateData,
  ): Promise<WeeklyReminderRecord | null> {
    const updated = await this.prisma.weeklyReminder.updateMany({
      where: { idUser },
      data,
    });

    if (updated.count !== 1) {
      return null;
    }

    return this.prisma.weeklyReminder.findUnique({
      where: { idUser },
      select: emailReminderSelect,
    });
  }

  async delete(idUser: string): Promise<boolean> {
    const deleted = await this.prisma.weeklyReminder.deleteMany({
      where: { idUser },
    });

    return deleted.count === 1;
  }
}
