import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { configureApp } from '../src/app.setup.js';
import { TokenService } from '../src/auth/token.service.js';
import type { ExportMovement } from '../src/exports/exports.repository.js';
import { ExportsRepository } from '../src/exports/exports.repository.js';
import { Prisma } from '../src/generated/prisma/client.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';

function binaryParser(
  response: NodeJS.ReadableStream,
  callback: (error: Error | null, body: Buffer) => void,
): void {
  const chunks: Buffer[] = [];

  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('Exports (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;
  const movements: ExportMovement[] = [];
  const categories = new Map<string, string>();
  const accounts = new Map<string, string>();
  let exports: Record<string, ReturnType<typeof vi.fn>>;

  function exportRequest() {
    return request(app.getHttpServer())
      .post('/api/exports')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse(binaryParser);
  }

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-secret-with-enough-entropy';
    process.env.DATABASE_URL =
      'postgresql://postgres:postgres@127.0.0.1:5432/tahiry_test';

    exports = {
      findMovements: vi.fn(async (_idUser: string, from?: Date, to?: Date) =>
        movements
          .filter(
            (movement) =>
              movement.loggedFor !== null &&
              (from === undefined || movement.loggedFor >= from) &&
              (to === undefined || movement.loggedFor <= to),
          )
          .sort(
            (left, right) =>
              (left.loggedFor?.getTime() ?? 0) -
              (right.loggedFor?.getTime() ?? 0),
          ),
      ),
      findCategoryNames: vi.fn(async (_idUser: string, ids: string[]) =>
        ids
          .filter((id) => categories.has(id))
          .map((id) => ({ id, catName: categories.get(id)! })),
      ),
      findAccountNames: vi.fn(async (_idUser: string, ids: string[]) =>
        ids
          .filter((id) => accounts.has(id))
          .map((id) => ({ id, name: accounts.get(id)! })),
      ),
    };

    const { AppModule } = await import('../src/app.module.js');

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(ExportsRepository)
      .useValue(exports)
      .compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();

    token = await app.get(TokenService).issue(USER_ID);
  });

  beforeEach(() => {
    movements.length = 0;
    categories.clear();
    accounts.clear();
    vi.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects requests without a bearer token', async () => {
    await request(app.getHttpServer())
      .post('/api/exports')
      .set('X-Forwarded-For', '198.51.100.12')
      .expect(401);
  });

  it('exports an xlsx workbook even without a body', async () => {
    categories.set(CATEGORY_ID, 'Food');
    accounts.set(CASH_ID, 'Cash');
    movements.push({
      idCategory: CATEGORY_ID,
      idAccount: CASH_ID,
      idAccountSource: null,
      title: 'Lunch',
      movementType: 'EXPENSE',
      amount: new Prisma.Decimal('12.34'),
      loggedFor: new Date('2026-11-10T00:00:00.000Z'),
    });

    const response = await exportRequest().expect(200);

    expect(response.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(response.headers['content-disposition']).toContain(
      'money-movements.xlsx',
    );
    expect(response.headers['x-ratelimit-limit']).toBe('10');

    const body = response.body as Buffer;
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(body.subarray(0, 2).toString()).toBe('PK');

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(body);
    const sheet = workbook.getWorksheet('Money movements');

    expect(sheet?.getRow(1).getCell(1).value).toBe('title');
    expect(sheet?.getRow(2).getCell(1).value).toBe('Lunch');
    expect(sheet?.getRow(2).getCell(2).value).toBe('Food');
    expect(sheet?.getRow(2).getCell(4).value).toBe(12.34);
  });

  it('passes the date range to the repository', async () => {
    await exportRequest()
      .send({ from: '2026-11-10', to: '2026-11-12' })
      .expect(200);

    expect(exports.findMovements).toHaveBeenCalledWith(
      USER_ID,
      new Date('2026-11-10T00:00:00.000Z'),
      new Date('2026-11-12T00:00:00.000Z'),
    );
  });

  it('rejects a reversed date range', async () => {
    const response = await exportRequest()
      .send({ from: '2026-11-12', to: '2026-11-10' })
      .expect(400);

    const body = JSON.parse((response.body as Buffer).toString()) as {
      error: { code: string };
    };

    expect(body.error.code).toBe('validation');
  });

  it('rejects an invalid date', async () => {
    await exportRequest().send({ from: '10-11-2026' }).expect(400);
  });
});
