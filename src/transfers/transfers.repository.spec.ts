import { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { TransfersRepository } from './transfers.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

const transfer = {
  id: 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b',
  idUser: USER_ID,
  idCategory: null,
  idAccount: SAVINGS_ID,
  idAccountSource: CASH_ID,
  movementType: 'TRANSFERT' as const,
  title: 'Transfer to Savings',
  description: null,
  amount: new Prisma.Decimal('40.00'),
  loggedFor: new Date('2026-01-15T00:00:00.000Z'),
  loggedAt: new Date('2026-01-15T10:30:00.000Z'),
};

function createRepository() {
  const prisma = {
    account: { findMany: vi.fn() },
    moneyMovement: {
      groupBy: vi.fn(),
      aggregate: vi.fn(),
      create: vi.fn(),
    },
  };

  return {
    prisma,
    repository: new TransfersRepository(prisma as unknown as PrismaService),
  };
}

describe('TransfersRepository', () => {
  it('finds only the user accounts among the given ids', async () => {
    const { prisma, repository } = createRepository();
    prisma.account.findMany.mockResolvedValue([
      { id: CASH_ID, name: 'Cash' },
      { id: SAVINGS_ID, name: 'Savings' },
    ]);

    await repository.findAccounts(USER_ID, [CASH_ID, SAVINGS_ID]);

    expect(prisma.account.findMany).toHaveBeenCalledWith({
      where: { idUser: USER_ID, id: { in: [CASH_ID, SAVINGS_ID] } },
      select: { id: true, name: true },
    });
  });

  it('computes the source balance from all movement types and transfers out', async () => {
    const { prisma, repository } = createRepository();
    prisma.moneyMovement.groupBy.mockResolvedValue([
      {
        movementType: 'INCOME',
        _sum: { amount: new Prisma.Decimal('100') },
      },
      {
        movementType: 'EXPENSE',
        _sum: { amount: new Prisma.Decimal('30') },
      },
      {
        movementType: 'TRANSFERT',
        _sum: { amount: new Prisma.Decimal('20') },
      },
    ]);
    prisma.moneyMovement.aggregate.mockResolvedValue({
      _sum: { amount: new Prisma.Decimal('10') },
    });

    const balance = await repository.sourceBalance(USER_ID, CASH_ID);

    expect(balance.toFixed(2)).toBe('80.00');
    expect(prisma.moneyMovement.groupBy).toHaveBeenCalledWith({
      by: ['movementType'],
      where: { idUser: USER_ID, idAccount: CASH_ID },
      _sum: { amount: true },
    });
    expect(prisma.moneyMovement.aggregate).toHaveBeenCalledWith({
      where: {
        idUser: USER_ID,
        idAccountSource: CASH_ID,
        movementType: 'TRANSFERT',
      },
      _sum: { amount: true },
    });
  });

  it('creates a TRANSFERT movement', async () => {
    const { prisma, repository } = createRepository();
    prisma.moneyMovement.create.mockResolvedValue(transfer);

    await expect(
      repository.create(USER_ID, {
        idAccount: SAVINGS_ID,
        idAccountSource: CASH_ID,
        amount: '40',
        title: 'Transfer to Savings',
        description: null,
      }),
    ).resolves.toEqual(transfer);

    expect(prisma.moneyMovement.create).toHaveBeenCalledWith({
      data: {
        idUser: USER_ID,
        movementType: 'TRANSFERT',
        idAccount: SAVINGS_ID,
        idAccountSource: CASH_ID,
        amount: '40',
        title: 'Transfer to Savings',
        description: null,
      },
      select: expect.objectContaining({ id: true }),
    });
  });
});
