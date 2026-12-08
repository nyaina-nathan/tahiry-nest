import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { MoneyMovementsRepository } from './money-movements.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const MOVEMENT_ID = 'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

const movement = {
  id: MOVEMENT_ID,
  idUser: USER_ID,
  idCategory: CATEGORY_ID,
  idAccount: ACCOUNT_ID,
  idAccountSource: null,
  movementType: 'EXPENSE' as const,
  title: 'Groceries',
  description: null,
  amount: new Prisma.Decimal('12.50'),
  loggedFor: new Date('2026-01-15T00:00:00.000Z'),
  loggedAt: new Date('2026-01-15T10:30:00.000Z'),
};

function createRepository() {
  const prisma = {
    $transaction: vi.fn(async (operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
    moneyMovement: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    category: { findFirst: vi.fn() },
    account: { findFirst: vi.fn() },
  };

  return {
    prisma,
    repository: new MoneyMovementsRepository(
      prisma as unknown as PrismaService,
    ),
  };
}

describe('MoneyMovementsRepository', () => {
  describe('findPage', () => {
    it('queries the owner page with a stable order', async () => {
      const { prisma, repository } = createRepository();
      prisma.moneyMovement.findMany.mockResolvedValue([movement]);
      prisma.moneyMovement.count.mockResolvedValue(1);

      await expect(repository.findPage(USER_ID, {}, 2, 10)).resolves.toEqual({
        items: [movement],
        total: 1,
      });

      expect(prisma.moneyMovement.findMany).toHaveBeenCalledWith({
        where: { idUser: USER_ID },
        select: expect.objectContaining({
          id: true,
          amount: true,
          loggedFor: true,
        }),
        orderBy: [
          { loggedFor: { sort: 'desc', nulls: 'last' } },
          { loggedAt: { sort: 'desc', nulls: 'last' } },
          { id: 'desc' },
        ],
        skip: 10,
        take: 10,
      });
      expect(prisma.moneyMovement.count).toHaveBeenCalledWith({
        where: { idUser: USER_ID },
      });
    });

    it('builds the movement, category, account, and date filters', async () => {
      const { prisma, repository } = createRepository();
      const from = new Date('2026-01-01T00:00:00.000Z');
      const to = new Date('2026-01-31T00:00:00.000Z');
      prisma.moneyMovement.findMany.mockResolvedValue([]);
      prisma.moneyMovement.count.mockResolvedValue(0);

      await repository.findPage(
        USER_ID,
        {
          movementType: 'TRANSFERT',
          idCategory: CATEGORY_ID,
          idAccount: ACCOUNT_ID,
          loggedForFrom: from,
          loggedForTo: to,
        },
        1,
        25,
      );

      expect(prisma.moneyMovement.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            idUser: USER_ID,
            movementType: 'TRANSFERT',
            idCategory: CATEGORY_ID,
            OR: [{ idAccount: ACCOUNT_ID }, { idAccountSource: ACCOUNT_ID }],
            loggedFor: { gte: from, lte: to },
          },
          skip: 0,
          take: 25,
        }),
      );
    });
  });

  describe('create', () => {
    it('creates the movement for the owner', async () => {
      const { prisma, repository } = createRepository();
      prisma.moneyMovement.create.mockResolvedValue(movement);

      await expect(
        repository.create(USER_ID, {
          idCategory: null,
          idAccount: null,
          title: 'Groceries',
          amount: '12.50',
        }),
      ).resolves.toEqual(movement);
      expect(prisma.moneyMovement.create).toHaveBeenCalledWith({
        data: {
          idUser: USER_ID,
          idCategory: null,
          idAccount: null,
          title: 'Groceries',
          amount: '12.50',
        },
        select: expect.objectContaining({ id: true }),
      });
    });
  });

  describe('update', () => {
    it('returns null when no owned movement was updated', async () => {
      const { prisma, repository } = createRepository();
      prisma.moneyMovement.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.update(USER_ID, MOVEMENT_ID, { title: 'Food' }),
      ).resolves.toBeNull();
      expect(prisma.moneyMovement.findFirst).not.toHaveBeenCalled();
    });

    it('returns the updated movement', async () => {
      const { prisma, repository } = createRepository();
      const updated = { ...movement, title: 'Food' };
      prisma.moneyMovement.updateMany.mockResolvedValue({ count: 1 });
      prisma.moneyMovement.findFirst.mockResolvedValue(updated);

      await expect(
        repository.update(USER_ID, MOVEMENT_ID, { title: 'Food' }),
      ).resolves.toEqual(updated);
      expect(prisma.moneyMovement.updateMany).toHaveBeenCalledWith({
        where: { id: MOVEMENT_ID, idUser: USER_ID },
        data: { title: 'Food' },
      });
    });
  });

  describe('delete', () => {
    it('returns true when the owned movement was deleted', async () => {
      const { prisma, repository } = createRepository();
      prisma.moneyMovement.deleteMany.mockResolvedValue({ count: 1 });

      await expect(repository.delete(USER_ID, MOVEMENT_ID)).resolves.toBe(true);
      expect(prisma.moneyMovement.deleteMany).toHaveBeenCalledWith({
        where: { id: MOVEMENT_ID, idUser: USER_ID },
      });
    });

    it('returns false when nothing was deleted', async () => {
      const { prisma, repository } = createRepository();
      prisma.moneyMovement.deleteMany.mockResolvedValue({ count: 0 });

      await expect(repository.delete(USER_ID, MOVEMENT_ID)).resolves.toBe(
        false,
      );
    });
  });

  describe('reference ownership', () => {
    it('checks categories and accounts against the owner', async () => {
      const { prisma, repository } = createRepository();
      prisma.category.findFirst.mockResolvedValue({ id: CATEGORY_ID });
      prisma.account.findFirst.mockResolvedValue(null);

      await expect(
        repository.categoryBelongsToUser(USER_ID, CATEGORY_ID),
      ).resolves.toBe(true);
      await expect(
        repository.accountBelongsToUser(USER_ID, ACCOUNT_ID),
      ).resolves.toBe(false);
      expect(prisma.category.findFirst).toHaveBeenCalledWith({
        where: { id: CATEGORY_ID, idUser: USER_ID },
        select: { id: true },
      });
      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: { id: ACCOUNT_ID, idUser: USER_ID },
        select: { id: true },
      });
    });
  });
});
