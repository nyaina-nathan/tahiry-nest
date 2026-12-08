import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import type { MoneyMovementsRepository } from './money-movements.repository.js';
import { MoneyMovementsService } from './money-movements.service.js';
import type { MovementRecord } from './money-movements.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const MOVEMENT_ID = 'd1e2f3a4-b5c6-4d7e-8f90-a1b2c3d4e5f6';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';

const LOGGED_FOR = new Date('2026-01-15T00:00:00.000Z');
const LOGGED_AT = new Date('2026-01-15T10:30:00.000Z');

const movement: MovementRecord = {
  id: MOVEMENT_ID,
  idUser: USER_ID,
  idCategory: CATEGORY_ID,
  idAccount: ACCOUNT_ID,
  idAccountSource: null,
  movementType: 'EXPENSE',
  title: 'Groceries',
  description: null,
  amount: new Prisma.Decimal('12.5'),
  loggedFor: LOGGED_FOR,
  loggedAt: LOGGED_AT,
};

const publicMovement = {
  id: MOVEMENT_ID,
  id_user: USER_ID,
  id_category: CATEGORY_ID,
  movement_type: 'EXPENSE',
  id_account: ACCOUNT_ID,
  id_account_source: null,
  title: 'Groceries',
  description: null,
  amount: '12.50',
  logged_for: '2026-01-15',
  logged_at: '2026-01-15T10:30:00.000Z',
};

describe('MoneyMovementsService', () => {
  let repository: {
    findPage: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    categoryBelongsToUser: ReturnType<typeof vi.fn>;
    accountBelongsToUser: ReturnType<typeof vi.fn>;
  };
  let service: MoneyMovementsService;

  beforeEach(() => {
    repository = {
      findPage: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      categoryBelongsToUser: vi.fn(),
      accountBelongsToUser: vi.fn(),
    };
    service = new MoneyMovementsService(
      repository as unknown as MoneyMovementsRepository,
    );
  });

  describe('list', () => {
    it('maps the page and converts date filters', async () => {
      repository.findPage.mockResolvedValue({ items: [movement], total: 3 });

      const result = await service.list(USER_ID, {
        movement_type: 'EXPENSE',
        id_category: CATEGORY_ID,
        id_account: ACCOUNT_ID,
        logged_for_from: '2026-01-01',
        logged_for_to: '2026-01-31',
        page: 2,
        page_size: 10,
      });

      expect(result).toEqual({
        items: [publicMovement],
        page: 2,
        page_size: 10,
        total: 3,
      });
      expect(repository.findPage).toHaveBeenCalledWith(
        USER_ID,
        {
          movementType: 'EXPENSE',
          idCategory: CATEGORY_ID,
          idAccount: ACCOUNT_ID,
          loggedForFrom: new Date('2026-01-01T00:00:00.000Z'),
          loggedForTo: new Date('2026-01-31T00:00:00.000Z'),
        },
        2,
        10,
      );
    });

    it('omits the filters that were not requested', async () => {
      repository.findPage.mockResolvedValue({ items: [], total: 0 });

      await service.list(USER_ID, { page: 1, page_size: 25 });

      expect(repository.findPage).toHaveBeenCalledWith(
        USER_ID,
        {
          movementType: undefined,
          idCategory: undefined,
          idAccount: undefined,
          loggedForFrom: undefined,
          loggedForTo: undefined,
        },
        1,
        25,
      );
    });
  });

  describe('create', () => {
    it('checks references and maps the created movement', async () => {
      repository.categoryBelongsToUser.mockResolvedValue(true);
      repository.accountBelongsToUser.mockResolvedValue(true);
      repository.create.mockResolvedValue(movement);

      const result = await service.create(USER_ID, {
        id_category: CATEGORY_ID,
        id_account: ACCOUNT_ID,
        movement_type: 'EXPENSE',
        title: 'Groceries',
        amount: '12.5',
        logged_for: '2026-01-15',
        logged_at: '2026-01-15T10:30:00.000Z',
      });

      expect(result).toEqual(publicMovement);
      expect(repository.categoryBelongsToUser).toHaveBeenCalledWith(
        USER_ID,
        CATEGORY_ID,
      );
      expect(repository.accountBelongsToUser).toHaveBeenCalledWith(
        USER_ID,
        ACCOUNT_ID,
      );
      expect(repository.create).toHaveBeenCalledWith(USER_ID, {
        idCategory: CATEGORY_ID,
        idAccount: ACCOUNT_ID,
        movementType: 'EXPENSE',
        title: 'Groceries',
        description: null,
        amount: '12.5',
        loggedFor: LOGGED_FOR,
        loggedAt: LOGGED_AT,
      });
    });

    it('leaves the dates to the database defaults when omitted', async () => {
      repository.create.mockResolvedValue(movement);

      await service.create(USER_ID, { title: 'Groceries', amount: '12.5' });

      expect(repository.create).toHaveBeenCalledWith(USER_ID, {
        idCategory: null,
        idAccount: null,
        title: 'Groceries',
        description: null,
        amount: '12.5',
      });
    });

    it('stores explicit null dates as null', async () => {
      repository.create.mockResolvedValue(movement);

      await service.create(USER_ID, {
        title: 'Groceries',
        amount: '12.5',
        logged_for: null,
        logged_at: null,
      });

      const data = repository.create.mock.calls[0][1];
      expect(data).toMatchObject({ loggedFor: null, loggedAt: null });
    });

    it('answers 404 when the category does not belong to the user', async () => {
      repository.categoryBelongsToUser.mockResolvedValue(false);

      await expect(
        service.create(USER_ID, {
          id_category: MISSING_ID,
          title: 'Groceries',
          amount: '12.5',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('answers 404 when the account does not belong to the user', async () => {
      repository.accountBelongsToUser.mockResolvedValue(false);

      await expect(
        service.create(USER_ID, {
          id_account: MISSING_ID,
          title: 'Groceries',
          amount: '12.5',
        }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.create).not.toHaveBeenCalled();
    });
  });

  describe('get', () => {
    it('returns a movement owned by the user', async () => {
      repository.findById.mockResolvedValue(movement);

      await expect(service.get(USER_ID, MOVEMENT_ID)).resolves.toEqual(
        publicMovement,
      );
      expect(repository.findById).toHaveBeenCalledWith(USER_ID, MOVEMENT_ID);
    });

    it('answers 404 for an unknown movement', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.get(USER_ID, MISSING_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 404 for a malformed id without querying', async () => {
      await expect(service.get(USER_ID, 'not-a-uuid')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.findById).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('answers 404 before validating the category when the movement is missing', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.update(USER_ID, MISSING_ID, { id_category: MISSING_ID }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.categoryBelongsToUser).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects converting a transfer to another movement type', async () => {
      repository.findById.mockResolvedValue({
        ...movement,
        movementType: 'TRANSFERT',
      });

      await expect(
        service.update(USER_ID, MOVEMENT_ID, { movement_type: 'EXPENSE' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('allows editing other fields on a transfer', async () => {
      repository.findById.mockResolvedValue({
        ...movement,
        movementType: 'TRANSFERT',
      });
      repository.update.mockResolvedValue({
        ...movement,
        movementType: 'TRANSFERT',
        title: 'Moved',
      });

      await service.update(USER_ID, MOVEMENT_ID, { title: 'Moved' });

      expect(repository.update).toHaveBeenCalledWith(USER_ID, MOVEMENT_ID, {
        title: 'Moved',
      });
    });

    it('answers 404 when the new category is not owned', async () => {
      repository.findById.mockResolvedValue(movement);
      repository.categoryBelongsToUser.mockResolvedValue(false);

      await expect(
        service.update(USER_ID, MOVEMENT_ID, { id_category: MISSING_ID }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('clears the category and converts the dates', async () => {
      repository.findById.mockResolvedValue(movement);
      repository.update.mockResolvedValue({
        ...movement,
        idCategory: null,
        loggedFor: new Date('2026-02-01T00:00:00.000Z'),
      });

      await service.update(USER_ID, MOVEMENT_ID, {
        id_category: null,
        amount: '20',
        logged_for: '2026-02-01',
        logged_at: '2026-02-01T08:00:00.000Z',
      });

      expect(repository.update).toHaveBeenCalledWith(USER_ID, MOVEMENT_ID, {
        idCategory: null,
        amount: '20',
        loggedFor: new Date('2026-02-01T00:00:00.000Z'),
        loggedAt: new Date('2026-02-01T08:00:00.000Z'),
      });
    });

    it('answers 404 when no owned movement was updated', async () => {
      repository.findById.mockResolvedValue(movement);
      repository.update.mockResolvedValue(null);

      await expect(
        service.update(USER_ID, MOVEMENT_ID, { title: 'Food' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes a movement owned by the user', async () => {
      repository.delete.mockResolvedValue(true);

      await expect(
        service.remove(USER_ID, MOVEMENT_ID),
      ).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith(USER_ID, MOVEMENT_ID);
    });

    it('answers 404 when nothing was deleted', async () => {
      repository.delete.mockResolvedValue(false);

      await expect(service.remove(USER_ID, MISSING_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 404 for a malformed id without deleting', async () => {
      await expect(
        service.remove(USER_ID, 'not-a-uuid'),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
