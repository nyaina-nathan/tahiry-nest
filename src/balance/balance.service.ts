import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { BalanceRepository } from './balance.repository.js';
import type { AccountBalance, Balance } from './balance.types.js';

const ZERO = new Prisma.Decimal(0);

type AccountTotals = {
  income: Prisma.Decimal;
  expense: Prisma.Decimal;
  transferIn: Prisma.Decimal;
  transferOut: Prisma.Decimal;
};

@Injectable()
export class BalanceService {
  constructor(private readonly balance: BalanceRepository) {}

  async get(userId: string): Promise<Balance> {
    const { accounts, byDestination, bySource } =
      await this.balance.getTotals(userId);

    const totalsById = new Map<string, AccountTotals>();

    for (const account of accounts) {
      totalsById.set(account.id, {
        income: ZERO,
        expense: ZERO,
        transferIn: ZERO,
        transferOut: ZERO,
      });
    }

    let unassignedIncome = ZERO;
    let unassignedExpense = ZERO;

    for (const row of byDestination) {
      const amount = row.amount ?? ZERO;

      if (row.idAccount === null) {
        if (row.movementType === 'INCOME') {
          unassignedIncome = unassignedIncome.plus(amount);
        } else if (row.movementType === 'EXPENSE') {
          unassignedExpense = unassignedExpense.plus(amount);
        }

        continue;
      }

      const totals = totalsById.get(row.idAccount);

      if (!totals) {
        continue;
      }

      if (row.movementType === 'INCOME') {
        totals.income = totals.income.plus(amount);
      } else if (row.movementType === 'EXPENSE') {
        totals.expense = totals.expense.plus(amount);
      } else if (row.movementType === 'TRANSFERT') {
        totals.transferIn = totals.transferIn.plus(amount);
      }
    }

    for (const row of bySource) {
      if (row.idAccountSource === null) {
        continue;
      }

      const totals = totalsById.get(row.idAccountSource);

      if (totals) {
        totals.transferOut = totals.transferOut.plus(row.amount ?? ZERO);
      }
    }

    const accountsBalance: AccountBalance[] = [];
    let globalIncome = unassignedIncome;
    let globalExpense = unassignedExpense;
    let globalBalance = unassignedIncome.minus(unassignedExpense);

    for (const account of accounts) {
      const totals = totalsById.get(account.id);

      if (!totals) {
        continue;
      }

      const balance = totals.income
        .minus(totals.expense)
        .plus(totals.transferIn)
        .minus(totals.transferOut);

      accountsBalance.push({
        id_account: account.id,
        name: account.name,
        income: totals.income.toFixed(2),
        expense: totals.expense.toFixed(2),
        balance: balance.toFixed(2),
      });

      globalIncome = globalIncome.plus(totals.income);
      globalExpense = globalExpense.plus(totals.expense);
      globalBalance = globalBalance.plus(balance);
    }

    return {
      income: globalIncome.toFixed(2),
      expense: globalExpense.toFixed(2),
      balance: globalBalance.toFixed(2),
      accounts: accountsBalance,
    };
  }
}
