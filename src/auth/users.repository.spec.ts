import type { PrismaService } from '../prisma/prisma.service.js';
import { UsersRepository } from './users.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const TOKEN_HASH = 'c'.repeat(64);

const user = {
  id: USER_ID,
  username: 'alice',
  email: 'alice@example.com',
  currency: 'USD',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

function createRepository() {
  const transaction = {
    user: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    account: { create: vi.fn() },
  };
  const prisma = {
    $transaction: vi.fn(
      async (callback: (client: typeof transaction) => unknown) =>
        callback(transaction),
    ),
  };

  return {
    transaction,
    repository: new UsersRepository(prisma as unknown as PrismaService),
  };
}

describe('UsersRepository', () => {
  describe('createWithDefaultAccount', () => {
    it('creates the user and a default cash account in the same transaction', async () => {
      const { transaction, repository } = createRepository();
      transaction.user.create.mockResolvedValue(user);
      transaction.account.create.mockResolvedValue({});

      const result = await repository.createWithDefaultAccount({
        username: 'alice',
        email: 'alice@example.com',
        passwordHash: 'hash',
        currency: 'USD',
      });

      expect(result).toBe(user);
      expect(transaction.user.create).toHaveBeenCalledWith({
        data: {
          username: 'alice',
          email: 'alice@example.com',
          passwordHash: 'hash',
          currency: 'USD',
        },
        select: expect.objectContaining({ id: true, username: true }),
      });
      expect(transaction.account.create).toHaveBeenCalledWith({
        data: { idUser: USER_ID, name: 'cash' },
      });
    });
  });

  describe('applyEmailChange', () => {
    const now = new Date('2026-01-01T00:10:00.000Z');

    it('returns invalid when no user has the token', async () => {
      const { transaction, repository } = createRepository();
      transaction.user.findFirst.mockResolvedValue(null);

      await expect(
        repository.applyEmailChange(TOKEN_HASH, now),
      ).resolves.toEqual({ status: 'invalid' });
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it('clears the pending change when the token expired', async () => {
      const { transaction, repository } = createRepository();
      transaction.user.findFirst.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        pendingEmail: 'new@example.com',
        emailChangeExpiresAt: new Date('2026-01-01T00:05:00.000Z'),
      });
      transaction.user.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        repository.applyEmailChange(TOKEN_HASH, now),
      ).resolves.toEqual({ status: 'expired' });
      expect(transaction.user.updateMany).toHaveBeenCalledWith({
        where: { id: USER_ID, emailChangeTokenHash: TOKEN_HASH },
        data: {
          pendingEmail: null,
          emailChangeTokenHash: null,
          emailChangeExpiresAt: null,
        },
      });
    });

    it('swaps the email and clears the pending fields', async () => {
      const { transaction, repository } = createRepository();
      transaction.user.findFirst.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        pendingEmail: 'new@example.com',
        emailChangeExpiresAt: new Date('2026-01-01T00:20:00.000Z'),
      });
      transaction.user.updateMany.mockResolvedValue({ count: 1 });

      await expect(
        repository.applyEmailChange(TOKEN_HASH, now),
      ).resolves.toEqual({
        status: 'confirmed',
        previousEmail: 'alice@example.com',
        newEmail: 'new@example.com',
      });
      expect(transaction.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: USER_ID,
          emailChangeTokenHash: TOKEN_HASH,
          pendingEmail: 'new@example.com',
          emailChangeExpiresAt: { gt: now },
        },
        data: {
          email: 'new@example.com',
          pendingEmail: null,
          emailChangeTokenHash: null,
          emailChangeExpiresAt: null,
        },
      });
    });

    it('returns invalid when a concurrent request already consumed the token', async () => {
      const { transaction, repository } = createRepository();
      transaction.user.findFirst.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        pendingEmail: 'new@example.com',
        emailChangeExpiresAt: new Date('2026-01-01T00:20:00.000Z'),
      });
      transaction.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        repository.applyEmailChange(TOKEN_HASH, now),
      ).resolves.toEqual({ status: 'invalid' });
    });
  });
});
