import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  ExportsRepository,
  type ExportMovement,
} from './exports.repository.js';
import type { ExportPayload } from './exports.schemas.js';

@Injectable()
export class ExportsService {
  constructor(private readonly exports: ExportsRepository) {}

  async create(userId: string, input: ExportPayload): Promise<Buffer> {
    const movements = await this.exports.findMovements(
      userId,
      input.from ? toDate(input.from) : undefined,
      input.to ? toDate(input.to) : undefined,
    );

    const categoryIds = movements
      .map((movement) => movement.idCategory)
      .filter((id): id is string => id !== null);
    const accountIds = movements
      .flatMap((movement) => [movement.idAccount, movement.idAccountSource])
      .filter((id): id is string => id !== null);

    const [categories, accounts] = await Promise.all([
      this.exports.findCategoryNames(userId, categoryIds),
      this.exports.findAccountNames(userId, accountIds),
    ]);

    const categoryNames = new Map(
      categories.map((category) => [category.id, category.catName]),
    );
    const accountNames = new Map(
      accounts.map((account) => [account.id, account.name]),
    );

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Money movements');

    worksheet.columns = [
      { header: 'title', key: 'title', width: 32 },
      { header: 'category', key: 'category', width: 24 },
      { header: 'account', key: 'account', width: 28 },
      { header: 'amount', key: 'amount', width: 14 },
      { header: 'type', key: 'type', width: 12 },
      { header: 'date', key: 'date', width: 14 },
    ];

    worksheet.getRow(1).font = { bold: true };
    worksheet.getColumn('amount').numFmt = '0.00';
    worksheet.getColumn('date').numFmt = 'yyyy-mm-dd';

    let totalMoneyMovedInCents = 0;
    let totalExpenseInCents = 0;
    let totalIncomeInCents = 0;

    for (const movement of movements) {
      const amountInCents = Math.round(Number(movement.amount) * 100);
      totalMoneyMovedInCents += amountInCents;

      if (movement.movementType === 'EXPENSE') {
        totalExpenseInCents += amountInCents;
      } else if (movement.movementType === 'INCOME') {
        totalIncomeInCents += amountInCents;
      }

      worksheet.addRow({
        title: movement.title,
        category: movement.idCategory
          ? (categoryNames.get(movement.idCategory) ?? '')
          : '',
        account: formatAccount(
          movement,
          movement.idAccount ? accountNames.get(movement.idAccount) : undefined,
          movement.idAccountSource
            ? accountNames.get(movement.idAccountSource)
            : undefined,
        ),
        amount: Number(movement.amount.toFixed(2)),
        type:
          movement.movementType === 'TRANSFERT'
            ? 'transfer'
            : movement.movementType.toLowerCase(),
        date: movement.loggedFor ?? null,
      });
    }

    worksheet.addRow([]);

    const summaryRows: [string, number][] = [
      ['Total money moved', totalMoneyMovedInCents],
      ['Total expense', totalExpenseInCents],
      ['Total income', totalIncomeInCents],
    ];

    for (const [label, amountInCents] of summaryRows) {
      const row = worksheet.addRow({
        title: label,
        amount: amountInCents / 100,
      });

      row.font = { bold: true };
    }

    const buffer = await workbook.xlsx.writeBuffer();

    return Buffer.from(new Uint8Array(buffer));
  }
}

function formatAccount(
  movement: ExportMovement,
  accountName: string | undefined,
  sourceAccountName: string | undefined,
): string {
  if (movement.movementType === 'TRANSFERT') {
    return [sourceAccountName, accountName].filter(Boolean).join(' → ');
  }

  return accountName ?? '';
}

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
