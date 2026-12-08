import { ConflictException, NotFoundException } from '@nestjs/common';
import type { AccountsRepository } from './accounts.repository.js';
import { AccountsService } from './accounts.service.js';
import type { AccountRecord } from './accounts.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';
const CREATED_AT = new Date('2026-01-01T00:00:00.000Z');

const account: AccountRecord = {
  id: ACCOUNT_ID,
  idUser: USER_ID,
  name: 'cash',
  createdAt: CREATED_AT,
};

const publicAccount = {
  id: ACCOUNT_ID,
  id_user: USER_ID,
  name: 'cash',
  created_at: CREATED_AT,
};

describe('AccountsService', () => {
  let repository: {
    findAll: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findByName: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let service: AccountsService;

  beforeEach(() => {
    repository = {
      findAll: vi.fn(),
      findById: vi.fn(),
      findByName: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = new AccountsService(repository as unknown as AccountsRepository);
  });

  describe('list', () => {
    it('maps the owner accounts', async () => {
      repository.findAll.mockResolvedValue([account]);

      await expect(service.list(USER_ID)).resolves.toEqual([publicAccount]);
      expect(repository.findAll).toHaveBeenCalledWith(USER_ID);
    });
  });

  describe('create', () => {
    it('rejects a case-insensitive duplicate name', async () => {
      repository.findByName.mockResolvedValue({ id: 'other-account' });

      await expect(
        service.create(USER_ID, { name: 'Cash' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('creates and maps the account', async () => {
      repository.findByName.mockResolvedValue(null);
      repository.create.mockResolvedValue(account);

      await expect(service.create(USER_ID, { name: 'cash' })).resolves.toEqual(
        publicAccount,
      );
      expect(repository.create).toHaveBeenCalledWith(USER_ID, 'cash');
    });
  });

  describe('get', () => {
    it('returns an account owned by the user', async () => {
      repository.findById.mockResolvedValue(account);

      await expect(service.get(USER_ID, ACCOUNT_ID)).resolves.toEqual(
        publicAccount,
      );
      expect(repository.findById).toHaveBeenCalledWith(USER_ID, ACCOUNT_ID);
    });

    it('answers 404 for an unknown account', async () => {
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
    it('answers 404 before checking the name when the account is missing', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(
        service.update(USER_ID, MISSING_ID, { name: 'Savings' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findByName).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects a name used by another account and excludes the current one', async () => {
      repository.findById.mockResolvedValue(account);
      repository.findByName.mockResolvedValue({ id: 'other-account' });

      await expect(
        service.update(USER_ID, ACCOUNT_ID, { name: 'Savings' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(repository.findByName).toHaveBeenCalledWith(
        USER_ID,
        'Savings',
        ACCOUNT_ID,
      );
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('updates and maps the renamed account', async () => {
      repository.findById.mockResolvedValue(account);
      repository.findByName.mockResolvedValue(null);
      repository.update.mockResolvedValue({
        ...account,
        name: 'Cash',
      });

      await expect(
        service.update(USER_ID, ACCOUNT_ID, { name: 'Cash' }),
      ).resolves.toEqual({ ...publicAccount, name: 'Cash' });
      expect(repository.update).toHaveBeenCalledWith(
        USER_ID,
        ACCOUNT_ID,
        'Cash',
      );
    });

    it('skips the duplicate lookup for an unchanged name', async () => {
      repository.findById.mockResolvedValue(account);
      repository.update.mockResolvedValue(account);

      await service.update(USER_ID, ACCOUNT_ID, { name: 'cash' });

      expect(repository.findByName).not.toHaveBeenCalled();
      expect(repository.update).toHaveBeenCalledWith(
        USER_ID,
        ACCOUNT_ID,
        'cash',
      );
    });
  });

  describe('remove', () => {
    it('deletes an account owned by the user', async () => {
      repository.delete.mockResolvedValue('deleted');

      await expect(
        service.remove(USER_ID, ACCOUNT_ID),
      ).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith(USER_ID, ACCOUNT_ID);
    });

    it('answers 404 when the account does not belong to the user', async () => {
      repository.delete.mockResolvedValue('not_found');

      await expect(service.remove(USER_ID, MISSING_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('answers 409 when it is the last remaining account', async () => {
      repository.delete.mockResolvedValue('last_account');

      await expect(service.remove(USER_ID, ACCOUNT_ID)).rejects.toBeInstanceOf(
        ConflictException,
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
