import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { MoneyMovementsRepository } from '../src/money-movements/money-movements.repository.js';
import type { MovementRecord } from '../src/money-movements/money-movements.types.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const OTHER_USER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';
const ACCOUNT_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const FOREIGN_CATEGORY_ID = 'f1e2d3c4-b5a6-4978-8b6a-5f4e3d2c1b0a';
const FOREIGN_ACCOUNT_ID = 'e1d2c3b4-a5f6-4e7d-8c9b-0a1f2e3d4c5b';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';

describe('Money movements (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let sequence: number;
  const store = new Map<string, MovementRecord>();
  const categories = new Map<string, string>();
  const accounts = new Map<string, string>();
  let movements: Record<string, ReturnType<typeof vi.fn>>;

  function nextMovementId(): string {
    sequence += 1;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  }

  function seedMovement(
    overrides: Partial<MovementRecord> = {},
  ): MovementRecord {
    const movement: MovementRecord = {
      id: nextMovementId(),
      idUser: USER_ID,
      idCategory: null,
      idAccount: null,
      idAccountSource: null,
      movementType: 'EXPENSE',
      title: 'Groceries',
      description: null,
      amount: new Prisma.Decimal('12.50'),
      loggedFor: new Date(Date.UTC(2026, 0, 15)),
      loggedAt: new Date(Date.UTC(2026, 0, 15, 10, 30)),
      ...overrides,
    };

    store.set(movement.id, movement);

    return movement;
  }

  function createMovement(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/money-movements')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    movements = {
      findPage: vi.fn(
        async (
          idUser: string,
          filters: {
            movementType?: string;
            idCategory?: string;
            idAccount?: string;
            loggedForFrom?: Date;
            loggedForTo?: Date;
          },
          page: number,
          pageSize: number,
        ) => {
          let rows = [...store.values()].filter(
            (movement) => movement.idUser === idUser,
          );

          if (filters.movementType) {
            rows = rows.filter(
              (movement) => movement.movementType === filters.movementType,
            );
          }

          if (filters.idCategory) {
            rows = rows.filter(
              (movement) => movement.idCategory === filters.idCategory,
            );
          }

          if (filters.idAccount) {
            rows = rows.filter(
              (movement) =>
                movement.idAccount === filters.idAccount ||
                movement.idAccountSource === filters.idAccount,
            );
          }

          if (filters.loggedForFrom) {
            rows = rows.filter(
              (movement) =>
                movement.loggedFor !== null &&
                movement.loggedFor >= filters.loggedForFrom!,
            );
          }

          if (filters.loggedForTo) {
            rows = rows.filter(
              (movement) =>
                movement.loggedFor !== null &&
                movement.loggedFor <= filters.loggedForTo!,
            );
          }

          rows.sort((left, right) => {
            const leftFor = left.loggedFor?.getTime() ?? 0;
            const rightFor = right.loggedFor?.getTime() ?? 0;

            if (leftFor !== rightFor) return rightFor - leftFor;

            const leftAt = left.loggedAt?.getTime() ?? 0;
            const rightAt = right.loggedAt?.getTime() ?? 0;

            if (leftAt !== rightAt) return rightAt - leftAt;

            return right.id.localeCompare(left.id);
          });

          return {
            items: rows.slice((page - 1) * pageSize, page * pageSize),
            total: rows.length,
          };
        },
      ),
      findById: vi.fn(async (idUser: string, id: string) => {
        const movement = store.get(id);

        return movement?.idUser === idUser ? movement : null;
      }),
      create: vi.fn(
        async (
          idUser: string,
          data: {
            idCategory?: string | null;
            idAccount?: string | null;
            movementType?: 'EXPENSE' | 'INCOME';
            title: string;
            description?: string | null;
            amount: string;
            loggedFor?: Date | null;
            loggedAt?: Date | null;
          },
        ) => {
          const movement: MovementRecord = {
            id: nextMovementId(),
            idUser,
            idCategory: data.idCategory ?? null,
            idAccount: data.idAccount ?? null,
            idAccountSource: null,
            movementType: data.movementType ?? 'EXPENSE',
            title: data.title,
            description: data.description ?? null,
            amount: new Prisma.Decimal(data.amount),
            loggedFor:
              data.loggedFor === undefined
                ? new Date(Date.UTC(2026, 0, 15))
                : data.loggedFor,
            loggedAt:
              data.loggedAt === undefined
                ? new Date(Date.UTC(2026, 0, 15, 10, 30))
                : data.loggedAt,
          };

          store.set(movement.id, movement);

          return movement;
        },
      ),
      update: vi.fn(
        async (
          idUser: string,
          id: string,
          data: {
            idCategory?: string | null;
            movementType?: 'EXPENSE' | 'INCOME';
            title?: string;
            description?: string | null;
            amount?: string;
            loggedFor?: Date | null;
            loggedAt?: Date | null;
          },
        ) => {
          const movement = store.get(id);

          if (!movement || movement.idUser !== idUser) {
            return null;
          }

          const updated: MovementRecord = {
            ...movement,
            ...data,
            ...(data.amount !== undefined
              ? { amount: new Prisma.Decimal(data.amount) }
              : {}),
          };

          store.set(id, updated);

          return updated;
        },
      ),
      delete: vi.fn(async (idUser: string, id: string) => {
        const movement = store.get(id);

        if (!movement || movement.idUser !== idUser) {
          return false;
        }

        store.delete(id);

        return true;
      }),
      categoryBelongsToUser: vi.fn(
        async (idUser: string, id: string) => categories.get(id) === idUser,
      ),
      accountBelongsToUser: vi.fn(
        async (idUser: string, id: string) => accounts.get(id) === idUser,
      ),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MoneyMovementsRepository)
      .useValue(movements)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  beforeEach(() => {
    store.clear();
    categories.clear();
    accounts.clear();
    sequence = 0;
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/money-movements')
      .set('X-Forwarded-For', '198.51.100.10')
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.body.error.code).toBe('authentication');
  });

  it('creates a movement with all fields', async () => {
    categories.set(CATEGORY_ID, USER_ID);
    accounts.set(ACCOUNT_ID, USER_ID);

    const response = await createMovement({
      id_category: CATEGORY_ID,
      id_account: ACCOUNT_ID,
      movement_type: 'INCOME',
      title: '  Salary  ',
      description: 'January',
      amount: '1500',
      logged_for: '2026-01-31',
      logged_at: '2026-01-31T09:00:00.000Z',
    }).expect(201);

    expect(response.body).toMatchObject({
      id_user: USER_ID,
      id_category: CATEGORY_ID,
      movement_type: 'INCOME',
      id_account: ACCOUNT_ID,
      id_account_source: null,
      title: 'Salary',
      description: 'January',
      amount: '1500.00',
      logged_for: '2026-01-31',
      logged_at: '2026-01-31T09:00:00.000Z',
    });
    expect(response.headers['x-ratelimit-limit']).toBe('60');
  });

  it('creates a movement with database defaults', async () => {
    const response = await createMovement({
      title: 'Groceries',
      amount: '12.5',
    }).expect(201);

    expect(response.body).toMatchObject({
      id_user: USER_ID,
      id_category: null,
      movement_type: 'EXPENSE',
      id_account: null,
      amount: '12.50',
      logged_for: '2026-01-15',
      logged_at: '2026-01-15T10:30:00.000Z',
    });
  });

  it('answers 404 for a category owned by another user', async () => {
    categories.set(FOREIGN_CATEGORY_ID, OTHER_USER_ID);

    const response = await createMovement({
      id_category: FOREIGN_CATEGORY_ID,
      title: 'Groceries',
      amount: '12.5',
    }).expect(404);

    expect(response.body.error.code).toBe('not_found');
  });

  it('answers 404 for an account owned by another user', async () => {
    accounts.set(FOREIGN_ACCOUNT_ID, OTHER_USER_ID);

    const response = await createMovement({
      id_account: FOREIGN_ACCOUNT_ID,
      title: 'Groceries',
      amount: '12.5',
    }).expect(404);

    expect(response.body.error.code).toBe('not_found');
  });

  it('rejects the TRANSFERT movement type', async () => {
    const response = await createMovement({
      movement_type: 'TRANSFERT',
      title: 'Transfer',
      amount: '12.5',
    }).expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('rejects an amount with more than two decimals', async () => {
    const response = await createMovement({
      title: 'Groceries',
      amount: '12.345',
    }).expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('paginates the owner movements in date order', async () => {
    seedMovement({
      loggedFor: new Date(Date.UTC(2026, 0, 10)),
      title: 'Oldest',
    });
    seedMovement({
      loggedFor: new Date(Date.UTC(2026, 0, 20)),
      title: 'Middle',
    });
    seedMovement({
      loggedFor: new Date(Date.UTC(2026, 0, 30)),
      title: 'Newest',
    });
    seedMovement({
      idUser: OTHER_USER_ID,
      loggedFor: new Date(Date.UTC(2026, 0, 31)),
      title: 'Foreign',
    });

    const firstPage = await request(app.getHttpServer())
      .get('/api/money-movements?page=1&page_size=2')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(firstPage.body).toMatchObject({ page: 1, page_size: 2, total: 3 });
    expect(
      firstPage.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Newest', 'Middle']);
    expect(firstPage.headers['x-ratelimit-limit']).toBe('120');

    const secondPage = await request(app.getHttpServer())
      .get('/api/money-movements?page=2&page_size=2')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      secondPage.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Oldest']);
  });

  it('filters by type, category, account, and date range', async () => {
    seedMovement({
      idCategory: CATEGORY_ID,
      idAccount: ACCOUNT_ID,
      loggedFor: new Date(Date.UTC(2026, 0, 5)),
      title: 'Expense',
    });
    seedMovement({
      movementType: 'INCOME',
      loggedFor: new Date(Date.UTC(2026, 0, 15)),
      title: 'Income',
    });
    seedMovement({
      movementType: 'TRANSFERT',
      idAccount: FOREIGN_ACCOUNT_ID,
      idAccountSource: ACCOUNT_ID,
      loggedFor: new Date(Date.UTC(2026, 0, 25)),
      title: 'Transfer',
    });

    const byType = await request(app.getHttpServer())
      .get('/api/money-movements?movement_type=INCOME')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      byType.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Income']);

    const byCategory = await request(app.getHttpServer())
      .get(`/api/money-movements?id_category=${CATEGORY_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      byCategory.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Expense']);

    const byAccount = await request(app.getHttpServer())
      .get(`/api/money-movements?id_account=${ACCOUNT_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      byAccount.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Transfer', 'Expense']);

    const byDate = await request(app.getHttpServer())
      .get(
        '/api/money-movements?logged_for_from=2026-01-10&logged_for_to=2026-01-20',
      )
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      byDate.body.items.map((item: { title: string }) => item.title),
    ).toEqual(['Income']);
  });

  it('gets one movement', async () => {
    const seeded = seedMovement();

    const response = await request(app.getHttpServer())
      .get(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: seeded.id,
      id_user: USER_ID,
      movement_type: 'EXPENSE',
      title: 'Groceries',
      amount: '12.50',
    });
  });

  it('answers 404 for a movement owned by another user', async () => {
    const seeded = seedMovement({ idUser: OTHER_USER_ID });

    await request(app.getHttpServer())
      .get(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('answers 404 for a malformed movement id', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/money-movements/not-a-uuid')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(response.body.error.code).toBe('not_found');
  });

  it('updates a movement and clears the category', async () => {
    const seeded = seedMovement({ idCategory: CATEGORY_ID });

    const response = await request(app.getHttpServer())
      .patch(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        id_category: null,
        title: 'Food',
        amount: '20',
        logged_for: '2026-02-01',
      })
      .expect(200);

    expect(response.body).toMatchObject({
      id: seeded.id,
      id_category: null,
      title: 'Food',
      amount: '20.00',
      logged_for: '2026-02-01',
    });
  });

  it('rejects an empty patch', async () => {
    const seeded = seedMovement();

    const response = await request(app.getHttpServer())
      .patch(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('rejects converting a transfer to another movement type', async () => {
    const seeded = seedMovement({ movementType: 'TRANSFERT' });

    await request(app.getHttpServer())
      .patch(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ movement_type: 'EXPENSE' })
      .expect(400);
  });

  it('answers 404 when patching a foreign category', async () => {
    const seeded = seedMovement();

    await request(app.getHttpServer())
      .patch(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ id_category: FOREIGN_CATEGORY_ID })
      .expect(404);
  });

  it('deletes a movement and then reports it missing', async () => {
    const seeded = seedMovement();

    await request(app.getHttpServer())
      .delete(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/money-movements/${seeded.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('answers 404 when deleting an unknown movement', async () => {
    await request(app.getHttpServer())
      .delete(`/api/money-movements/${MISSING_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});
