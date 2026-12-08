import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { EmailRemindersRepository } from './email-reminders.repository.js';
import { EmailRemindersService } from './email-reminders.service.js';
import type { WeeklyReminderRecord } from './email-reminders.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const REMINDER_ID = 'f1e2d3c4-b5a6-4978-8b6a-5f4e3d2c1b0a';

const reminder: WeeklyReminderRecord = {
  id: REMINDER_ID,
  idUser: USER_ID,
  dayOfWeek: 1,
  time: new Date('1970-01-01T09:30:00.000Z'),
};

const publicReminder = {
  id: REMINDER_ID,
  id_user: USER_ID,
  day_of_week: 1,
  time: '09:30:00',
};

describe('EmailRemindersService', () => {
  let repository: {
    findByUserId: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let service: EmailRemindersService;

  beforeEach(() => {
    repository = {
      findByUserId: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = new EmailRemindersService(
      repository as unknown as EmailRemindersRepository,
    );
  });

  describe('get', () => {
    it('returns the reminder owned by the user', async () => {
      repository.findByUserId.mockResolvedValue(reminder);

      await expect(service.get(USER_ID)).resolves.toEqual(publicReminder);
      expect(repository.findByUserId).toHaveBeenCalledWith(USER_ID);
    });

    it('answers 404 when the user has no reminder', async () => {
      repository.findByUserId.mockResolvedValue(null);

      await expect(service.get(USER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('create', () => {
    it('stores the normalized time and maps the response', async () => {
      repository.findByUserId.mockResolvedValue(null);
      repository.create.mockResolvedValue(reminder);

      await expect(
        service.create(USER_ID, { day_of_week: 1, time: '09:30:00' }),
      ).resolves.toEqual(publicReminder);
      expect(repository.create).toHaveBeenCalledWith(
        USER_ID,
        1,
        new Date('1970-01-01T09:30:00.000Z'),
      );
    });

    it('answers 409 when the user already has a reminder', async () => {
      repository.findByUserId.mockResolvedValue(reminder);

      await expect(
        service.create(USER_ID, { day_of_week: 2, time: '10:00:00' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('maps a unique violation to 409', async () => {
      repository.findByUserId.mockResolvedValue(null);
      repository.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.create(USER_ID, { day_of_week: 2, time: '10:00:00' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('update', () => {
    it('updates only the provided fields', async () => {
      repository.update.mockResolvedValue({ ...reminder, dayOfWeek: 4 });

      await expect(
        service.update(USER_ID, { day_of_week: 4 }),
      ).resolves.toEqual({ ...publicReminder, day_of_week: 4 });
      expect(repository.update).toHaveBeenCalledWith(USER_ID, {
        dayOfWeek: 4,
      });
    });

    it('converts a provided time', async () => {
      repository.update.mockResolvedValue({
        ...reminder,
        time: new Date('1970-01-01T20:15:30.000Z'),
      });

      await expect(
        service.update(USER_ID, { time: '20:15:30' }),
      ).resolves.toEqual({ ...publicReminder, time: '20:15:30' });
      expect(repository.update).toHaveBeenCalledWith(USER_ID, {
        time: new Date('1970-01-01T20:15:30.000Z'),
      });
    });

    it('answers 404 when no reminder was updated', async () => {
      repository.update.mockResolvedValue(null);

      await expect(
        service.update(USER_ID, { day_of_week: 4 }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes the reminder', async () => {
      repository.delete.mockResolvedValue(true);

      await expect(service.remove(USER_ID)).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith(USER_ID);
    });

    it('answers 404 when nothing was deleted', async () => {
      repository.delete.mockResolvedValue(false);

      await expect(service.remove(USER_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
