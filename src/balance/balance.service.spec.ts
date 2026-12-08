import { Prisma } from '../generated/prisma/client.js';
import type { BalanceRepository } from './balance.repository.js';
import { BalanceService } from './balance.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

const accounts = [
  { id: CASH_ID, name: 'Cash' },
  { id: SAVINGS_ID, name: 'Savings' },
];

function decimal(value: string): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

describe('BalanceService', () => {
  let repository: { getTotals: ReturnType<typeof vi.fn> };
  let service: BalanceService;

  beforeEach(() => {
    repository = { getTotals: vi.fn() };
    service = new BalanceService(repository as unknown as BalanceRepository);
  });

  it('returns zeroes for a user with no accounts or movements', async () => {
    repository.getTotals.mockResolvedValue({
      accounts: [],
      byDestination: [],
      bySource: [],
    });

    await expect(service.get(USER_ID)).resolves.toEqual({
      income: '0.00',
      expense: '0.00',
      balance: '0.00',
      accounts: [],
    });
  });

  it('derives per-account and global balances', async () => {
    repository.getTotals.mockResolvedValue({
      accounts,
      byDestination: [
        {
          idAccount: CASH_ID,
          movementType: 'INCOME',
          amount: decimal('100.10'),
        },
        {
          idAccount: CASH_ID,
          movementType: 'EXPENSE',
          amount: decimal('30.05'),
        },
        {
          idAccount: SAVINGS_ID,
          movementType: 'TRANSFERT',
          amount: decimal('20.00'),
        },
        { idAccount: null, movementType: 'INCOME', amount: decimal('5.55') },
        { idAccount: null, movementType: 'EXPENSE', amount: decimal('1.11') },
      ],
      bySource: [{ idAccountSource: CASH_ID, amount: decimal('20.00') }],
    });

    await expect(service.get(USER_ID)).resolves.toEqual({
      income: '105.65',
      expense: '31.16',
      balance: '74.49',
      accounts: [
        {
          id_account: CASH_ID,
          name: 'Cash',
          income: '100.10',
          expense: '30.05',
          balance: '50.05',
        },
        {
          id_account: SAVINGS_ID,
          name: 'Savings',
          income: '0.00',
          expense: '0.00',
          balance: '20.00',
        },
      ],
    });
  });

  it('keeps decimal sums exact', async () => {
    repository.getTotals.mockResolvedValue({
      accounts: [accounts[0]],
      byDestination: [
        { idAccount: CASH_ID, movementType: 'INCOME', amount: decimal('0.10') },
        { idAccount: CASH_ID, movementType: 'INCOME', amount: decimal('0.20') },
      ],
      bySource: [],
    });

    const balance = await service.get(USER_ID);

    expect(balance.balance).toBe('0.30');
    expect(balance.accounts[0]?.balance).toBe('0.30');
  });

  it('reports zeroed totals for accounts without movements', async () => {
    repository.getTotals.mockResolvedValue({
      accounts,
      byDestination: [],
      bySource: [],
    });

    const balance = await service.get(USER_ID);

    expect(balance.accounts).toEqual([
      {
        id_account: CASH_ID,
        name: 'Cash',
        income: '0.00',
        expense: '0.00',
        balance: '0.00',
      },
      {
        id_account: SAVINGS_ID,
        name: 'Savings',
        income: '0.00',
        expense: '0.00',
        balance: '0.00',
      },
    ]);
  });
});
