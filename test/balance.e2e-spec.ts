import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';
import { BalanceRepository } from '../src/balance/balance.repository.js';
import { Prisma } from '../src/generated/prisma/client.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';

describe('Balance (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  let balance: { getTotals: ReturnType<typeof vi.fn> };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    balance = {
      getTotals: vi.fn(async () => ({
        accounts: [
          { id: CASH_ID, name: 'Cash' },
          { id: SAVINGS_ID, name: 'Savings' },
        ],
        byDestination: [
          {
            idAccount: CASH_ID,
            movementType: 'INCOME',
            amount: new Prisma.Decimal('100.00'),
          },
          {
            idAccount: SAVINGS_ID,
            movementType: 'TRANSFERT',
            amount: new Prisma.Decimal('20.00'),
          },
        ],
        bySource: [
          { idAccountSource: CASH_ID, amount: new Prisma.Decimal('20.00') },
        ],
      })),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(BalanceRepository)
      .useValue(balance)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    await request(app.getHttpServer())
      .get('/api/balance')
      .set('X-Forwarded-For', '198.51.100.11')
      .expect(401);
  });

  it('returns the lifetime and per-account balances', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/balance')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).toEqual({
      income: '100.00',
      expense: '0.00',
      balance: '100.00',
      accounts: [
        {
          id_account: CASH_ID,
          name: 'Cash',
          income: '100.00',
          expense: '0.00',
          balance: '80.00',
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
    expect(response.headers['x-ratelimit-limit']).toBe('120');
  });
});
