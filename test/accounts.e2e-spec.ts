import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AccountsRepository } from '../src/accounts/accounts.repository.js';
import type { AccountRecord } from '../src/accounts/accounts.types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const OTHER_USER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const MISSING_ID = '00000000-0000-4000-8000-000000000999';

describe('Accounts (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let sequence: number;
  const store = new Map<string, AccountRecord>();
  let accounts: Record<string, ReturnType<typeof vi.fn>>;

  function nextAccountId(): string {
    sequence += 1;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  }

  function createdAt(): Date {
    return new Date(Date.UTC(2026, 0, 1, 0, 0, sequence));
  }

  function seedAccount(idUser: string, name: string): AccountRecord {
    const account: AccountRecord = {
      id: nextAccountId(),
      idUser,
      name,
      createdAt: createdAt(),
    };

    store.set(account.id, account);

    return account;
  }

  function createAccount(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/accounts')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    accounts = {
      findAll: vi.fn(async (idUser: string) =>
        [...store.values()]
          .filter((account) => account.idUser === idUser)
          .sort(
            (left, right) =>
              (left.createdAt?.getTime() ?? 0) -
                (right.createdAt?.getTime() ?? 0) ||
              left.name.localeCompare(right.name),
          ),
      ),
      findById: vi.fn(async (idUser: string, id: string) => {
        const account = store.get(id);

        return account?.idUser === idUser ? account : null;
      }),
      findByName: vi.fn(
        async (idUser: string, name: string, excludeId?: string) => {
          const match = [...store.values()].find(
            (account) =>
              account.idUser === idUser &&
              account.id !== excludeId &&
              account.name.toLowerCase() === name.toLowerCase(),
          );

          return match ? { id: match.id } : null;
        },
      ),
      create: vi.fn(async (idUser: string, name: string) => {
        const account: AccountRecord = {
          id: nextAccountId(),
          idUser,
          name,
          createdAt: createdAt(),
        };

        store.set(account.id, account);

        return account;
      }),
      update: vi.fn(async (idUser: string, id: string, name: string) => {
        const account = store.get(id);

        if (!account || account.idUser !== idUser) {
          return null;
        }

        const updated = { ...account, name };
        store.set(id, updated);

        return updated;
      }),
      delete: vi.fn(async (idUser: string, id: string) => {
        const account = store.get(id);

        if (!account || account.idUser !== idUser) {
          return 'not_found';
        }

        const count = [...store.values()].filter(
          (candidate) => candidate.idUser === idUser,
        ).length;

        if (count <= 1) {
          return 'last_account';
        }

        store.delete(id);

        return 'deleted';
      }),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(AccountsRepository)
      .useValue(accounts)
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
      .get('/api/accounts')
      .set('X-Forwarded-For', '198.51.100.10')
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.body.error.code).toBe('authentication');
  });

  it('creates an account and returns the spec shape', async () => {
    const response = await createAccount({ name: '  Savings  ' }).expect(201);

    expect(response.body).toEqual({
      id: expect.any(String),
      id_user: USER_ID,
      name: 'Savings',
      created_at: expect.any(String),
    });
    expect(response.headers['x-ratelimit-limit']).toBe('60');
  });

  it('rejects an account without a name', async () => {
    const response = await createAccount({}).expect(400);

    expect(response.body.error.code).toBe('validation');
    expect(response.body.error.details.issues.length).toBeGreaterThan(0);
  });

  it('rejects a duplicate name compared case-insensitively', async () => {
    await createAccount({ name: 'cash' }).expect(201);

    const response = await createAccount({ name: 'Cash' }).expect(409);

    expect(response.body.error.code).toBe('conflict');
  });

  it('lists only the authenticated user accounts in creation order', async () => {
    await createAccount({ name: 'Savings' }).expect(201);
    await createAccount({ name: 'Cash' }).expect(201);
    seedAccount(OTHER_USER_ID, 'Rent');

    const response = await request(app.getHttpServer())
      .get('/api/accounts')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(
      response.body.map((account: { name: string }) => account.name),
    ).toEqual(['Savings', 'Cash']);
    expect(response.headers['x-ratelimit-limit']).toBe('120');
  });

  it('gets one account', async () => {
    const created = await createAccount({ name: 'cash' }).expect(201);

    const response = await request(app.getHttpServer())
      .get(`/api/accounts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual(created.body);
  });

  it('answers 404 for an account owned by another user', async () => {
    const foreign = seedAccount(OTHER_USER_ID, 'Rent');

    await request(app.getHttpServer())
      .get(`/api/accounts/${foreign.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('answers 404 for a malformed account id', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/accounts/not-a-uuid')
      .set('Authorization', `Bearer ${token}`)
      .expect(404);

    expect(response.body.error.code).toBe('not_found');
  });

  it('renames an account', async () => {
    const created = await createAccount({ name: 'cash' }).expect(201);

    const response = await request(app.getHttpServer())
      .patch(`/api/accounts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cash' })
      .expect(200);

    expect(response.body).toEqual({ ...created.body, name: 'Cash' });
  });

  it('rejects renaming to a name another account already uses', async () => {
    seedAccount(USER_ID, 'cash');
    const savings = seedAccount(USER_ID, 'savings');

    const response = await request(app.getHttpServer())
      .patch(`/api/accounts/${savings.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Cash' })
      .expect(409);

    expect(response.body.error.code).toBe('conflict');
  });

  it('rejects an empty patch', async () => {
    const created = await createAccount({ name: 'cash' }).expect(201);

    const response = await request(app.getHttpServer())
      .patch(`/api/accounts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('answers 404 when patching an unknown account', async () => {
    await request(app.getHttpServer())
      .patch(`/api/accounts/${MISSING_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Savings' })
      .expect(404);
  });

  it('deletes an account when another one remains', async () => {
    seedAccount(USER_ID, 'cash');
    const savings = seedAccount(USER_ID, 'savings');

    await request(app.getHttpServer())
      .delete(`/api/accounts/${savings.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/accounts/${savings.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });

  it('refuses to delete the only remaining account', async () => {
    const cash = seedAccount(USER_ID, 'cash');

    const response = await request(app.getHttpServer())
      .delete(`/api/accounts/${cash.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(409);

    expect(response.body.error.code).toBe('conflict');
  });

  it('answers 404 when deleting an unknown account', async () => {
    await request(app.getHttpServer())
      .delete(`/api/accounts/${MISSING_ID}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(404);
  });
});
