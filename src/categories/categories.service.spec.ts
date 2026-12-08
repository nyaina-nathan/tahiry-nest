import { NotFoundException } from '@nestjs/common';
import type { CategoriesRepository } from './categories.repository.js';
import { CategoriesService } from './categories.service.js';
import type { CategoryRecord } from './categories.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';

const category: CategoryRecord = {
  id: CATEGORY_ID,
  idUser: USER_ID,
  catType: 'EXPENSE',
  catName: 'Food',
};

const publicCategory = {
  id: CATEGORY_ID,
  id_user: USER_ID,
  cat_type: 'EXPENSE',
  cat_name: 'Food',
};

describe('CategoriesService', () => {
  let repository: {
    findAll: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let service: CategoriesService;

  beforeEach(() => {
    repository = {
      findAll: vi.fn(),
      findById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    };
    service = new CategoriesService(
      repository as unknown as CategoriesRepository,
    );
  });

  describe('list', () => {
    it('passes the requested type and maps the rows', async () => {
      repository.findAll.mockResolvedValue([category]);

      await expect(
        service.list(USER_ID, { cat_type: 'EXPENSE' }),
      ).resolves.toEqual([publicCategory]);
      expect(repository.findAll).toHaveBeenCalledWith(USER_ID, 'EXPENSE');
    });

    it('lists all categories when no type is requested', async () => {
      repository.findAll.mockResolvedValue([category]);

      await service.list(USER_ID, {});

      expect(repository.findAll).toHaveBeenCalledWith(USER_ID, undefined);
    });
  });

  describe('create', () => {
    it('sends only the provided fields and maps the response', async () => {
      repository.create.mockResolvedValue(category);

      await expect(
        service.create(USER_ID, { cat_name: 'Food' }),
      ).resolves.toEqual(publicCategory);
      expect(repository.create).toHaveBeenCalledWith(USER_ID, {
        catName: 'Food',
      });
    });

    it('passes an explicit type through', async () => {
      repository.create.mockResolvedValue({
        ...category,
        catType: 'INCOME',
        catName: 'Salary',
      });

      await service.create(USER_ID, {
        cat_name: 'Salary',
        cat_type: 'INCOME',
      });

      expect(repository.create).toHaveBeenCalledWith(USER_ID, {
        catType: 'INCOME',
        catName: 'Salary',
      });
    });
  });

  describe('get', () => {
    it('returns a category owned by the user', async () => {
      repository.findById.mockResolvedValue(category);

      await expect(service.get(USER_ID, CATEGORY_ID)).resolves.toEqual(
        publicCategory,
      );
      expect(repository.findById).toHaveBeenCalledWith(USER_ID, CATEGORY_ID);
    });

    it('answers 404 for an unknown category', async () => {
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
    it('updates only the provided fields', async () => {
      repository.update.mockResolvedValue({
        ...category,
        catName: 'Groceries',
      });

      await expect(
        service.update(USER_ID, CATEGORY_ID, { cat_name: 'Groceries' }),
      ).resolves.toEqual({ ...publicCategory, cat_name: 'Groceries' });
      expect(repository.update).toHaveBeenCalledWith(USER_ID, CATEGORY_ID, {
        catName: 'Groceries',
      });
    });

    it('answers 404 when no owned category was updated', async () => {
      repository.update.mockResolvedValue(null);

      await expect(
        service.update(USER_ID, MISSING_ID, { cat_name: 'Groceries' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('remove', () => {
    it('deletes a category owned by the user', async () => {
      repository.delete.mockResolvedValue(true);

      await expect(
        service.remove(USER_ID, CATEGORY_ID),
      ).resolves.toBeUndefined();
      expect(repository.delete).toHaveBeenCalledWith(USER_ID, CATEGORY_ID);
    });

    it('answers 404 when nothing was deleted', async () => {
      repository.delete.mockResolvedValue(false);

      await expect(service.remove(USER_ID, MISSING_ID)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
