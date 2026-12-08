import type { PrismaService } from '../prisma/prisma.service.js';
import { ExportsRepository } from './exports.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

function createRepository() {
  const prisma = {
    moneyMovement: { findMany: vi.fn() },
    category: { findMany: vi.fn() },
    account: { findMany: vi.fn() },
  };

  return {
    prisma,
    repository: new ExportsRepository(prisma as unknown as PrismaService),
  };
}

describe('ExportsRepository', () => {
  it('queries all owner movements when no range is requested', async () => {
    const { prisma, repository } = createRepository();
    prisma.moneyMovement.findMany.mockResolvedValue([]);

    await repository.findMovements(USER_ID);

    expect(prisma.moneyMovement.findMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID },
      orderBy: [{ loggedFor: 'asc' }, { loggedAt: 'asc' }, { id: 'asc' }],
      select: expect.objectContaining({
        idCategory: true,
        idAccount: true,
        idAccountSource: true,
        amount: true,
      }),
    });
  });

  it('applies the inclusive logged_for range', async () => {
    const { prisma, repository } = createRepository();
    const from = new Date('2026-11-10T00:00:00.000Z');
    const to = new Date('2026-11-12T00:00:00.000Z');
    prisma.moneyMovement.findMany.mockResolvedValue([]);

    await repository.findMovements(USER_ID, from, to);

    expect(prisma.moneyMovement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { idUser: USER_ID, loggedFor: { gte: from, lte: to } },
      }),
    );
  });

  it('looks up category and account names for the owner', async () => {
    const { prisma, repository } = createRepository();
    prisma.category.findMany.mockResolvedValue([
      { id: CATEGORY_ID, catName: 'Food' },
    ]);
    prisma.account.findMany.mockResolvedValue([
      { id: ACCOUNT_ID, name: 'Cash' },
    ]);

    await repository.findCategoryNames(USER_ID, [CATEGORY_ID]);
    await repository.findAccountNames(USER_ID, [ACCOUNT_ID]);

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID, id: { in: [CATEGORY_ID] } },
      select: { id: true, catName: true },
    });
    expect(prisma.account.findMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID, id: { in: [ACCOUNT_ID] } },
      select: { id: true, name: true },
    });
  });
});
