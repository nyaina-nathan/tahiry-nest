import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { BalanceRepository } from './balance.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

function createRepository() {
  const prisma = {
    $transaction: vi.fn(async (operations: Promise<unknown>[]) =>
      Promise.all(operations),
    ),
    account: { findMany: vi.fn() },
    moneyMovement: { groupBy: vi.fn() },
  };

  return {
    prisma,
    repository: new BalanceRepository(prisma as unknown as PrismaService),
  };
}

describe('BalanceRepository', () => {
  it('returns the accounts and raw aggregates for the owner', async () => {
    const { prisma, repository } = createRepository();
    const accounts = [
      { id: CASH_ID, name: 'Cash' },
      { id: SAVINGS_ID, name: 'Savings' },
    ];
    prisma.account.findMany.mockResolvedValue(accounts);
    prisma.moneyMovement.groupBy
      .mockResolvedValueOnce([
        {
          idAccount: CASH_ID,
          movementType: 'INCOME',
          _sum: { amount: new Prisma.Decimal('100') },
        },
      ])
      .mockResolvedValueOnce([
        {
          idAccountSource: CASH_ID,
          _sum: { amount: new Prisma.Decimal('20') },
        },
      ]);

    await expect(repository.getTotals(USER_ID)).resolves.toEqual({
      accounts,
      byDestination: [
        {
          idAccount: CASH_ID,
          movementType: 'INCOME',
          amount: new Prisma.Decimal('100'),
        },
      ],
      bySource: [
        {
          idAccountSource: CASH_ID,
          amount: new Prisma.Decimal('20'),
        },
      ],
    });

    expect(prisma.account.findMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true },
    });
    expect(prisma.moneyMovement.groupBy).toHaveBeenNthCalledWith(1, {
      by: ['idAccount', 'movementType'],
      where: { idUser: USER_ID },
      _sum: { amount: true },
    });
    expect(prisma.moneyMovement.groupBy).toHaveBeenNthCalledWith(2, {
      by: ['idAccountSource'],
      where: { idUser: USER_ID, movementType: 'TRANSFERT' },
      _sum: { amount: true },
    });
  });
});
