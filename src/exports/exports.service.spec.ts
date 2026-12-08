import ExcelJS from 'exceljs';
import { Prisma } from '../generated/prisma/client.js';
import type {
  ExportsRepository,
  ExportMovement,
} from './exports.repository.js';
import { ExportsService } from './exports.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const CASH_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const SAVINGS_ID = 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e';
const CATEGORY_ID = 'c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f';

const expense: ExportMovement = {
  idCategory: CATEGORY_ID,
  idAccount: CASH_ID,
  idAccountSource: null,
  title: 'Lunch',
  movementType: 'EXPENSE',
  amount: new Prisma.Decimal('12.34'),
  loggedFor: new Date('2026-11-10T00:00:00.000Z'),
};

const income: ExportMovement = {
  idCategory: null,
  idAccount: CASH_ID,
  idAccountSource: null,
  title: 'Salary',
  movementType: 'INCOME',
  amount: new Prisma.Decimal('100'),
  loggedFor: new Date('2026-11-11T00:00:00.000Z'),
};

const transfer: ExportMovement = {
  idCategory: null,
  idAccount: SAVINGS_ID,
  idAccountSource: CASH_ID,
  title: 'Transfer',
  movementType: 'TRANSFERT',
  amount: new Prisma.Decimal('50'),
  loggedFor: new Date('2026-11-12T00:00:00.000Z'),
};

async function readSheet(buffer: Buffer): Promise<ExcelJS.Worksheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const worksheet = workbook.getWorksheet('Money movements');

  if (!worksheet) {
    throw new Error('The export did not contain the expected worksheet.');
  }

  return worksheet;
}

function cellDate(value: ExcelJS.CellValue): string | null {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === 'number') {
    return new Date(Date.UTC(1899, 11, 30) + value * 86_400_000)
      .toISOString()
      .slice(0, 10);
  }

  return null;
}

describe('ExportsService', () => {
  let repository: {
    findMovements: ReturnType<typeof vi.fn>;
    findCategoryNames: ReturnType<typeof vi.fn>;
    findAccountNames: ReturnType<typeof vi.fn>;
  };
  let service: ExportsService;

  beforeEach(() => {
    repository = {
      findMovements: vi.fn(),
      findCategoryNames: vi.fn(),
      findAccountNames: vi.fn(),
    };
    service = new ExportsService(repository as unknown as ExportsRepository);
  });

  it('writes the movement rows and summary totals', async () => {
    repository.findMovements.mockResolvedValue([expense, income, transfer]);
    repository.findCategoryNames.mockResolvedValue([
      { id: CATEGORY_ID, catName: 'Food' },
    ]);
    repository.findAccountNames.mockResolvedValue([
      { id: CASH_ID, name: 'Cash' },
      { id: SAVINGS_ID, name: 'Savings' },
    ]);

    const buffer = await service.create(USER_ID, {});
    const sheet = await readSheet(buffer);

    expect(repository.findMovements).toHaveBeenCalledWith(
      USER_ID,
      undefined,
      undefined,
    );

    expect(sheet.getRow(1).values).toEqual([
      undefined,
      'title',
      'category',
      'account',
      'amount',
      'type',
      'date',
    ]);

    expect(sheet.getRow(2).getCell(1).value).toBe('Lunch');
    expect(sheet.getRow(2).getCell(2).value).toBe('Food');
    expect(sheet.getRow(2).getCell(3).value).toBe('Cash');
    expect(sheet.getRow(2).getCell(4).value).toBe(12.34);
    expect(sheet.getRow(2).getCell(5).value).toBe('expense');
    expect(cellDate(sheet.getRow(2).getCell(6).value)).toBe('2026-11-10');

    expect(sheet.getRow(3).getCell(1).value).toBe('Salary');
    expect(sheet.getRow(3).getCell(2).value).toBe('');
    expect(sheet.getRow(3).getCell(5).value).toBe('income');

    expect(sheet.getRow(4).getCell(1).value).toBe('Transfer');
    expect(sheet.getRow(4).getCell(3).value).toBe('Cash → Savings');
    expect(sheet.getRow(4).getCell(5).value).toBe('transfer');

    expect(sheet.getRow(6).getCell(1).value).toBe('Total money moved');
    expect(sheet.getRow(6).getCell(4).value).toBe(162.34);
    expect(sheet.getRow(7).getCell(1).value).toBe('Total expense');
    expect(sheet.getRow(7).getCell(4).value).toBe(12.34);
    expect(sheet.getRow(8).getCell(1).value).toBe('Total income');
    expect(sheet.getRow(8).getCell(4).value).toBe(100);
  });

  it('passes the requested date range to the repository', async () => {
    repository.findMovements.mockResolvedValue([]);
    repository.findCategoryNames.mockResolvedValue([]);
    repository.findAccountNames.mockResolvedValue([]);

    await service.create(USER_ID, { from: '2026-11-10', to: '2026-11-12' });

    expect(repository.findMovements).toHaveBeenCalledWith(
      USER_ID,
      new Date('2026-11-10T00:00:00.000Z'),
      new Date('2026-11-12T00:00:00.000Z'),
    );
  });

  it('writes headers and zero totals for an empty history', async () => {
    repository.findMovements.mockResolvedValue([]);
    repository.findCategoryNames.mockResolvedValue([]);
    repository.findAccountNames.mockResolvedValue([]);

    const sheet = await readSheet(await service.create(USER_ID, {}));

    expect(sheet.getRow(1).getCell(1).value).toBe('title');
    expect(sheet.getRow(2).getCell(1).value).toBeNull();
    expect(sheet.getRow(3).getCell(1).value).toBe('Total money moved');
    expect(sheet.getRow(3).getCell(4).value).toBe(0);
  });
});
