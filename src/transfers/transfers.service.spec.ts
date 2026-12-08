import { ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { MovementRecord } from '../money-movements/money-movements.types.js';
import type { TransfersRepository } from './transfers.repository.js';
import { TransfersService } from './transfers.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const TRANSFER_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';

const transfer: MovementRecord = {
  id: TRANSFER_ID,
  idUser: USER_ID,
  idCategory: null,
  idAccount: SAVINGS_ID,
  idAccountSource: CASH_ID,
  movementType: 'TRANSFERT',
  title: 'Transfer to Savings',
  description: null,
  amount: new Prisma.Decimal('40'),
  loggedFor: new Date('2026-01-15T00:00:00.000Z'),
  loggedAt: new Date('2026-01-15T10:30:00.000Z'),
};

const publicTransfer = {
  id: TRANSFER_ID,
  id_user: USER_ID,
  id_category: null,
  movement_type: 'TRANSFERT',
  id_account: SAVINGS_ID,
  id_account_source: CASH_ID,
  title: 'Transfer to Savings',
  description: null,
  amount: '40.00',
  logged_for: '2026-01-15',
  logged_at: '2026-01-15T10:30:00.000Z',
};

const accounts = [
  { id: CASH_ID, name: 'Cash' },
  { id: SAVINGS_ID, name: 'Savings' },
];

describe('TransfersService', () => {
  let repository: {
    findAccounts: ReturnType<typeof vi.fn>;
    sourceBalance: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
  };
  let service: TransfersService;

  beforeEach(() => {
    repository = {
      findAccounts: vi.fn(),
      sourceBalance: vi.fn(),
      create: vi.fn(),
    };
    service = new TransfersService(
      repository as unknown as TransfersRepository,
    );
  });

  it('creates a transfer with the destination as default title', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('100'));
    repository.create.mockResolvedValue(transfer);

    await expect(
      service.create(USER_ID, {
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '40',
      }),
    ).resolves.toEqual(publicTransfer);

    expect(repository.sourceBalance).toHaveBeenCalledWith(USER_ID, CASH_ID);
    expect(repository.create).toHaveBeenCalledWith(USER_ID, {
      idAccount: SAVINGS_ID,
      idAccountSource: CASH_ID,
      amount: '40',
      title: 'Transfer to Savings',
      description: null,
    });
  });

  it('passes explicit metadata through', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('100'));
    repository.create.mockResolvedValue({
      ...transfer,
      title: 'Monthly savings',
      description: 'November',
      loggedFor: new Date('2026-11-17T00:00:00.000Z'),
      loggedAt: new Date('2026-11-17T12:00:00.000Z'),
    });

    await service.create(USER_ID, {
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '25.50',
      title: 'Monthly savings',
      description: 'November',
      logged_for: '2026-11-17',
      logged_at: '2026-11-17T12:00:00.000Z',
    });

    expect(repository.create).toHaveBeenCalledWith(USER_ID, {
      idAccount: SAVINGS_ID,
      idAccountSource: CASH_ID,
      amount: '25.50',
      title: 'Monthly savings',
      description: 'November',
      loggedFor: new Date('2026-11-17T00:00:00.000Z'),
      loggedAt: new Date('2026-11-17T12:00:00.000Z'),
    });
  });

  it('stores explicit null dates as null', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('100'));
    repository.create.mockResolvedValue({
      ...transfer,
      loggedFor: null,
      loggedAt: null,
    });

    await service.create(USER_ID, {
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '10',
      logged_for: null,
      logged_at: null,
    });

    expect(repository.create).toHaveBeenCalledWith(
      USER_ID,
      expect.objectContaining({ loggedFor: null, loggedAt: null }),
    );
  });

  it('allows a transfer for exactly the available balance', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('10'));
    repository.create.mockResolvedValue({
      ...transfer,
      amount: new Prisma.Decimal('10'),
    });

    await expect(
      service.create(USER_ID, {
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '10',
      }),
    ).resolves.toBeDefined();
  });

  it('rejects a transfer that exceeds the source balance', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('9.99'));

    await expect(
      service.create(USER_ID, {
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '10',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('rejects a negative source balance', async () => {
    repository.findAccounts.mockResolvedValue(accounts);
    repository.sourceBalance.mockResolvedValue(new Prisma.Decimal('-1'));

    await expect(
      service.create(USER_ID, {
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '1',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('answers 404 when either account does not belong to the user', async () => {
    repository.findAccounts.mockResolvedValue([accounts[0]]);

    await expect(
      service.create(USER_ID, {
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '10',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(repository.sourceBalance).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });
});
