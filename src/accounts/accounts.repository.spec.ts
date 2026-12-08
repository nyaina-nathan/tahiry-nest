import type { PrismaService } from '../prisma/prisma.service.js';
import { AccountsRepository } from './accounts.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

const account = {
  id: ACCOUNT_ID,
  idUser: USER_ID,
  name: 'cash',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

function createRepository() {
  const transaction = {
    account: {
      findFirst: vi.fn(),
      count: vi.fn(),
      delete: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(
      async (callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
    ),
    account: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  return {
    transaction,
    prisma,
    repository: new AccountsRepository(prisma as unknown as PrismaService),
  };
}

describe('AccountsRepository', () => {
  describe('findAll', () => {
    it('selects the account fields in creation order', async () => {
      const { prisma, repository } = createRepository();
      prisma.account.findMany.mockResolvedValue([account]);

      await expect(repository.findAll(USER_ID)).resolves.toEqual([account]);
      expect(prisma.account.findMany).toHaveBeenCalledWith({
        where: { idUser: USER_ID },
        select: expect.objectContaining({
          id: true,
          idUser: true,
          name: true,
          createdAt: true,
        }),
        orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
      });
    });
  });

  describe('findByName', () => {
    it('compares names case-insensitively', async () => {
      const { prisma, repository } = createRepository();
      prisma.account.findFirst.mockResolvedValue({ id: ACCOUNT_ID });

      await repository.findByName(USER_ID, 'Cash');

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          idUser: USER_ID,
          name: { equals: 'Cash', mode: 'insensitive' },
        },
        select: { id: true },
      });
    });

    it('excludes the account being renamed', async () => {
      const { prisma, repository } = createRepository();
      prisma.account.findFirst.mockResolvedValue(null);

      await repository.findByName(USER_ID, 'Cash', ACCOUNT_ID);

      expect(prisma.account.findFirst).toHaveBeenCalledWith({
        where: {
          idUser: USER_ID,
          name: { equals: 'Cash', mode: 'insensitive' },
          id: { not: ACCOUNT_ID },
        },
        select: { id: true },
      });
    });
  });

  describe('update', () => {
    it('returns null when no owned account was updated', async () => {
      const { prisma, repository } = createRepository();
      prisma.account.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.update(USER_ID, ACCOUNT_ID, 'Savings'),
      ).resolves.toBeNull();
      expect(prisma.account.findFirst).not.toHaveBeenCalled();
    });

    it('returns the updated account', async () => {
      const { prisma, repository } = createRepository();
      const updated = { ...account, name: 'Savings' };
      prisma.account.updateMany.mockResolvedValue({ count: 1 });
      prisma.account.findFirst.mockResolvedValue(updated);

      await expect(
        repository.update(USER_ID, ACCOUNT_ID, 'Savings'),
      ).resolves.toEqual(updated);
      expect(prisma.account.updateMany).toHaveBeenCalledWith({
        where: { id: ACCOUNT_ID, idUser: USER_ID },
        data: { name: 'Savings' },
      });
    });
  });

  describe('delete', () => {
    it('returns not_found for a foreign or missing account', async () => {
      const { transaction, repository } = createRepository();
      transaction.account.findFirst.mockResolvedValue(null);

      await expect(repository.delete(USER_ID, ACCOUNT_ID)).resolves.toBe(
        'not_found',
      );
      expect(transaction.account.count).not.toHaveBeenCalled();
      expect(transaction.account.delete).not.toHaveBeenCalled();
    });

    it('refuses to delete the last account', async () => {
      const { transaction, repository } = createRepository();
      transaction.account.findFirst.mockResolvedValue({ id: ACCOUNT_ID });
      transaction.account.count.mockResolvedValue(1);

      await expect(repository.delete(USER_ID, ACCOUNT_ID)).resolves.toBe(
        'last_account',
      );
      expect(transaction.account.delete).not.toHaveBeenCalled();
    });

    it('deletes when the user owns another account', async () => {
      const { transaction, repository } = createRepository();
      transaction.account.findFirst.mockResolvedValue({ id: ACCOUNT_ID });
      transaction.account.count.mockResolvedValue(2);
      transaction.account.delete.mockResolvedValue(account);

      await expect(repository.delete(USER_ID, ACCOUNT_ID)).resolves.toBe(
        'deleted',
      );
      expect(transaction.account.delete).toHaveBeenCalledWith({
        where: { id: ACCOUNT_ID },
      });
    });
  });
});
