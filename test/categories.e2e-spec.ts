import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { CategoriesRepository } from '../src/categories/categories.repository.js';
import type { CategoryRecord } from '../src/categories/categories.types.js';
import { TokenService } from '../src/auth/token.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const OTHER_USER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';

describe('Categories (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let sequence: number;
  const store = new Map<string, CategoryRecord>();
  let categories: Record<string, ReturnType<typeof vi.fn>>;

  function nextCategoryId(): string {
    sequence += 1;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  }

  function createCategory(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/categories')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    categories = {
      findAll: vi.fn(async (idUser: string, catType?: string) =>
        [...store.values()]
          .filter(
            (category) =>
              category.idUser === idUser &&
              (catType === undefined || category.catType === catType),
          )
          .sort((left, right) => left.catName.localeCompare(right.catName)),
      ),
      findById: vi.fn(async (idUser: string, id: string) => {
        const category = store.get(id);

        return category?.idUser === idUser ? category : null;
      }),
      create: vi.fn(
        async (idUser: string, data: { catType?: string; catName: string }) => {
          const category: CategoryRecord = {
            id: nextCategoryId(),
            idUser,
            catType: data.catType ?? 'EXPENSE',
            catName: data.catName,
          };

          store.set(category.id, category);

          return category;
        },
      ),
      update: vi.fn(
        async (
          idUser: string,
          id: string,
          data: { catType?: string; catName?: string },
        ) => {
          const category = store.get(id);

          if (!category || category.idUser !== idUser) {
            return null;
          }

          const updated = { ...category, ...data };
          store.set(id, updated);

          return updated;
        },
      ),
      delete: vi.fn(async (idUser: string, id: string) => {
        const category = store.get(id);

        if (!category || category.idUser !== idUser) {
          return false;
        }

        store.delete(id);

        return true;
      }),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(CategoriesRepository)
      .useValue(categories)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  beforeEach(() => {
    store.clear();
    sequence = 0;
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/categories')
      .set('X-Forwarded-For', '198.51.100.10')
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.body.error.code).toBe('authentication');
  });

  it('creates a category and returns the spec shape', async () => {
    const response = await createCategory({ cat_name: '  Food  ' }).expect(201);

    expect(response.body).toEqual({
      id: expect.any(String),
      id_user: USER_ID,
      cat_type: 'EXPENSE',
      cat_name: 'Food',
    });
    expect(response.headers['x-ratelimit-limit']).toBe('60');
  });

  it('creates a category with an explicit type', async () => {
    const response = await createCategory({
      cat_name: 'Salary',
      cat_type: 'INCOME',
    }).expect(201);

    expect(response.body.cat_type).toBe('INCOME');
  });

  it('rejects a category without a name', async () => {
    const response = await createCategory({ cat_type: 'EXPENSE' }).expect(400);

    expect(response.body.error.code).toBe('validation');
    expect(response.body.error.details.issues.length).toBeGreaterThan(0);
  });

  it('lists only the authenticated user categories', async () => {
    await createCategory({ cat_name: 'Salary', cat_type: 'INCOME' }).expect(
      201,
    );
    await createCategory({ cat_name: 'Food', cat_type: 'EXPENSE' }).expect(201);

    store.set('11111111-1111-4111-8111-111111111111', {
      id: '11111111-1111-4111-8111-111111111111',
      idUser: OTHER_USER_ID,
      catType: 'EXPENSE',
      catName: 'Rent',
    });

    const all = await request(app.getHttpServer())
      .get('/api/categories')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      all.body.map((category: { cat_name: string }) => category.cat_name),
    ).toEqual(['Food', 'Salary']);
    expect(all.headers['x-ratelimit-limit']).toBe('120');

    const income = await request(app.getHttpServer())
      .get('/api/categories?cat_type=INCOME')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(income.body).toEqual([
      {
        id: expect.any(String),
        id_user: USER_ID,
        cat_type: 'INCOME',
        cat_name: 'Salary',
      },
    ]);
  });

  it('rejects an unknown category type filter', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/categories?cat_type=TRANSFERT')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('gets one category', async () => {
    const created = await createCategory({ cat_name: 'Food' }).expect(201);

    const response = await request(app.getHttpServer())
      .get(`/api/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual(created.body);
  });

  it('answers 404 for a category owned by another user', async () => {
    store.set('22222222-2222-4222-8222-222222222222', {
      id: '22222222-2222-4222-8222-222222222222',
      idUser: OTHER_USER_ID,
      catType: 'EXPENSE',
      catName: 'Rent',
    });

    await request(app.getHttpServer())
      .get('/api/categories/22222222-2222-4222-8222-222222222222')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('answers 404 for a malformed category id', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/categories/not-a-uuid')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(response.body.error.code).toBe('not_found');
  });

  it('updates a category', async () => {
    const created = await createCategory({ cat_name: 'Food' }).expect(201);

    const response = await request(app.getHttpServer())
      .patch(`/api/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ cat_name: 'Groceries', cat_type: 'INCOME' })
      .expect(200);

    expect(response.body).toEqual({
      id: created.body.id,
      id_user: USER_ID,
      cat_type: 'INCOME',
      cat_name: 'Groceries',
    });
  });

  it('rejects an empty patch', async () => {
    const created = await createCategory({ cat_name: 'Food' }).expect(201);

    const response = await request(app.getHttpServer())
      .patch(`/api/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('answers 404 when patching an unknown category', async () => {
    await request(app.getHttpServer())
      .patch(`/api/categories/${MISSING_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ cat_name: 'Groceries' })
      .expect(404);
  });

  it('deletes a category and then reports it missing', async () => {
    const created = await createCategory({ cat_name: 'Food' }).expect(201);

    await request(app.getHttpServer())
      .delete(`/api/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/categories/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('answers 404 when deleting an unknown category', async () => {
    await request(app.getHttpServer())
      .delete(`/api/categories/${MISSING_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});
