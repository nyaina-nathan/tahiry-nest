import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';
import { Prisma } from '../src/generated/prisma/client.js';
import type { MovementRecord } from '../src/money-movements/money-movements.types.js';
import { TransfersRepository } from '../src/transfers/transfers.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const OTHER_USER_ID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const FOREIGN_ID = 'f1e2d3c4-b5a6-4978-8b6a-5f4e3d2c1b0a';

type StoredAccount = {
  id: string;
  idUser: string;
  name: string;
  balance: Prisma.Decimal;
};

describe('Transfer (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let sequence: number;
  const accounts = new Map<string, StoredAccount>();
  let transfers: Record<string, ReturnType<typeof vi.fn>>;

  function nextTransferId(): string {
    sequence += 1;

    return `00000000-0000-4000-8000-${String(sequence).padStart(12, '0')}`;
  }

  function seedAccount(
    id: string,
    idUser: string,
    name: string,
    balance: string,
  ): void {
    accounts.set(id, {
      id,
      idUser,
      name,
      balance: new Prisma.Decimal(balance),
    });
  }

  function transfer(body: Record<string, unknown>) {
    return request(app.getHttpServer())
      .post('/api/transfer')
      .set('Authorization', `Bearer ${token}`)
      .send(body);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    transfers = {
      findAccounts: vi.fn(async (idUser: string, ids: string[]) =>
        [...accounts.values()]
          .filter(
            (account) => account.idUser === idUser && ids.includes(account.id),
          )
          .map((account) => ({ id: account.id, name: account.name })),
      ),
      sourceBalance: vi.fn(async (idUser: string, id: string) => {
        const account = accounts.get(id);

        if (!account || account.idUser !== idUser) {
          return new Prisma.Decimal(0);
        }

        return account.balance;
      }),
      create: vi.fn(
        async (
          idUser: string,
          data: {
            idAccount: string;
            idAccountSource: string;
            amount: string;
            title: string;
            description?: string | null;
            loggedFor?: Date | null;
            loggedAt?: Date | null;
          },
        ) => {
          const movement: MovementRecord = {
            id: nextTransferId(),
            idUser,
            idCategory: null,
            idAccount: data.idAccount,
            idAccountSource: data.idAccountSource,
            movementType: 'TRANSFERT',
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

          return movement;
        },
      ),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(TransfersRepository)
      .useValue(transfers)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  beforeEach(() => {
    accounts.clear();
    sequence = 0;
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/transfer')
      .set('X-Forwarded-For', '198.51.100.10')
      .send({
        id_account_source: CASH_ID,
        id_account: SAVINGS_ID,
        amount: '10.00',
      })
      .expect(401);

    expect(response.headers['www-authenticate']).toBe('Bearer');
  });

  it('creates a transfer with the destination as default title', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '100.00');
    seedAccount(SAVINGS_ID, USER_ID, 'Savings', '0');

    const response = await transfer({
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '40.00',
    }).expect(201);

    expect(response.body).toMatchObject({
      id_user: USER_ID,
      movement_type: 'TRANSFERT',
      id_account: SAVINGS_ID,
      id_account_source: CASH_ID,
      title: 'Transfer to Savings',
      amount: '40.00',
      description: null,
    });
    expect(response.headers['x-ratelimit-limit']).toBe('30');
  });

  it('accepts explicit transfer metadata', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '100.00');
    seedAccount(SAVINGS_ID, USER_ID, 'Savings', '0');

    const response = await transfer({
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '25.50',
      title: '  Monthly savings  ',
      description: 'November',
      logged_for: '2026-11-17',
      logged_at: '2026-11-17T12:00:00.000Z',
    }).expect(201);

    expect(response.body).toMatchObject({
      title: 'Monthly savings',
      description: 'November',
      logged_for: '2026-11-17',
      logged_at: '2026-11-17T12:00:00.000Z',
    });
  });

  it('rejects a transfer that exceeds the source balance', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '10.00');
    seedAccount(SAVINGS_ID, USER_ID, 'Savings', '0');

    const response = await transfer({
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '10.01',
    }).expect(409);

    expect(response.body.error).toMatchObject({
      code: 'conflict',
      message:
        'The source account does not have enough funds for this transfer.',
    });
  });

  it('answers 404 when an account belongs to another user', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '100.00');
    seedAccount(FOREIGN_ID, OTHER_USER_ID, 'Foreign', '100.00');

    const response = await transfer({
      id_account_source: CASH_ID,
      id_account: FOREIGN_ID,
      amount: '10.00',
    }).expect(404);

    expect(response.body.error).toMatchObject({
      code: 'not_found',
      message: 'Account not found.',
    });
  });

  it('rejects the same source and destination account', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '100.00');

    const response = await transfer({
      id_account_source: CASH_ID,
      id_account: CASH_ID,
      amount: '10.00',
    }).expect(400);

    expect(response.body.error.code).toBe('validation');
  });

  it('rejects a zero or negative amount', async () => {
    seedAccount(CASH_ID, USER_ID, 'Cash', '100.00');
    seedAccount(SAVINGS_ID, USER_ID, 'Savings', '0');

    await transfer({
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '0.00',
    }).expect(400);

    await transfer({
      id_account_source: CASH_ID,
      id_account: SAVINGS_ID,
      amount: '-1.00',
    }).expect(400);
  });
});
