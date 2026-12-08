import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { MovementType } from '../money-movements/money-movements.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type DestinationTotal = {
  idAccount: string | null;
  movementType: MovementType;
  amount: Prisma.Decimal | null;
};

export type SourceTotal = {
  idAccountSource: string | null;
  amount: Prisma.Decimal | null;
};

export type BalanceTotals = {
  accounts: { id: string; name: string }[];
  byDestination: DestinationTotal[];
  bySource: SourceTotal[];
};

@Injectable()
export class BalanceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async getTotals(idUser: string): Promise<BalanceTotals> {
    const [accounts, byDestination, bySource] = await this.prisma.$transaction([
      this.prisma.account.findMany({
        where: { idUser },
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: { id: true, name: true },
      }),
      this.prisma.moneyMovement.groupBy({
        by: ['idAccount', 'movementType'],
        where: { idUser },
        _sum: { amount: true },
      }),
      this.prisma.moneyMovement.groupBy({
        by: ['idAccountSource'],
        where: { idUser, movementType: 'TRANSFERT' },
        _sum: { amount: true },
      }),
    ]);

    return {
      accounts,
      byDestination: byDestination.map((row) => ({
        idAccount: row.idAccount,
        movementType: row.movementType as MovementType,
        amount: row._sum.amount,
      })),
      bySource: bySource.map((row) => ({
        idAccountSource: row.idAccountSource,
        amount: row._sum.amount,
      })),
    };
  }
}
