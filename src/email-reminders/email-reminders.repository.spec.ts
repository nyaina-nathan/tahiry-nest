import type { PrismaService } from '../prisma/prisma.service.js';
import { EmailRemindersRepository } from './email-reminders.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const REMINDER_ID = 'f1e2d3c4-b5a6-4978-8b6a-5f4e3d2c1b0a';
const TIME = new Date('1970-01-01T09:30:00.000Z');

const reminder = {
  id: REMINDER_ID,
  idUser: USER_ID,
  dayOfWeek: 1,
  time: TIME,
};

function createRepository() {
  const prisma = {
    weeklyReminder: {
      findUnique: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
  };

  return {
    prisma,
    repository: new EmailRemindersRepository(
      prisma as unknown as PrismaService,
    ),
  };
}

describe('EmailRemindersRepository', () => {
  it('finds the reminder by owner', async () => {
    const { prisma, repository } = createRepository();
    prisma.weeklyReminder.findUnique.mockResolvedValue(reminder);

    await expect(repository.findByUserId(USER_ID)).resolves.toEqual(reminder);
    expect(prisma.weeklyReminder.findUnique).toHaveBeenCalledWith({
      where: { idUser: USER_ID },
      select: expect.objectContaining({
        id: true,
        idUser: true,
        dayOfWeek: true,
        time: true,
      }),
    });
  });

  it('creates the reminder with the stored time', async () => {
    const { prisma, repository } = createRepository();
    prisma.weeklyReminder.create.mockResolvedValue(reminder);

    await expect(repository.create(USER_ID, 1, TIME)).resolves.toEqual(
      reminder,
    );
    expect(prisma.weeklyReminder.create).toHaveBeenCalledWith({
      data: { idUser: USER_ID, dayOfWeek: 1, time: TIME },
      select: expect.objectContaining({ id: true }),
    });
  });

  it('returns null when no reminder was updated', async () => {
    const { prisma, repository } = createRepository();
    prisma.weeklyReminder.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      repository.update(USER_ID, { dayOfWeek: 4 }),
    ).resolves.toBeNull();
    expect(prisma.weeklyReminder.findUnique).not.toHaveBeenCalled();
  });

  it('returns the updated reminder', async () => {
    const { prisma, repository } = createRepository();
    const updated = { ...reminder, dayOfWeek: 4 };
    prisma.weeklyReminder.updateMany.mockResolvedValue({ count: 1 });
    prisma.weeklyReminder.findUnique.mockResolvedValue(updated);

    await expect(repository.update(USER_ID, { dayOfWeek: 4 })).resolves.toEqual(
      updated,
    );
    expect(prisma.weeklyReminder.updateMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID },
      data: { dayOfWeek: 4 },
    });
  });

  it('deletes the owner reminder', async () => {
    const { prisma, repository } = createRepository();
    prisma.weeklyReminder.deleteMany.mockResolvedValue({ count: 1 });

    await expect(repository.delete(USER_ID)).resolves.toBe(true);
    expect(prisma.weeklyReminder.deleteMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID },
    });
  });

  it('returns false when nothing was deleted', async () => {
    const { prisma, repository } = createRepository();
    prisma.weeklyReminder.deleteMany.mockResolvedValue({ count: 0 });

    await expect(repository.delete(USER_ID)).resolves.toBe(false);
  });
});
