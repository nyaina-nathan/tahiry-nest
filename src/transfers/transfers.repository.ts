import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import {
  movementSelect,
  type MovementRecord,
} from '../money-movements/money-movements.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type TransferAccount = {
  id: string;
  name: string;
};

export type TransferCreateData = {
  idAccount: string;
  idAccountSource: string;
  amount: string;
  title: string;
  description?: string | null;
  loggedFor?: Date | null;
  loggedAt?: Date | null;
};

const ZERO = new Prisma.Decimal(0);

@Injectable()
export class TransfersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAccounts(idUser: string, ids: string[]): Promise<TransferAccount[]> {
    return this.prisma.account.findMany({
      where: { idUser, id: { in: ids } },
      select: { id: true, name: true },
    });
  }

  /** The account's all-time balance, including transfers on both sides. */
  async sourceBalance(
    idUser: string,
    idAccount: string,
  ): Promise<Prisma.Decimal> {
    const [byDestination, bySource] = await Promise.all([
      this.prisma.moneyMovement.groupBy({
        by: ['movementType'],
        where: { idUser, idAccount },
        _sum: { amount: true },
      }),
      this.prisma.moneyMovement.aggregate({
        where: {
          idUser,
          idAccountSource: idAccount,
          movementType: 'TRANSFERT',
        },
        _sum: { amount: true },
      }),
    ]);

    let balance = ZERO;

    for (const row of byDestination) {
      const amount = row._sum.amount ?? ZERO;

      if (row.movementType === 'INCOME' || row.movementType === 'TRANSFERT') {
        balance = balance.plus(amount);
      } else if (row.movementType === 'EXPENSE') {
        balance = balance.minus(amount);
      }
    }

    return balance.minus(bySource._sum.amount ?? ZERO);
  }

  create(idUser: string, data: TransferCreateData): Promise<MovementRecord> {
    return this.prisma.moneyMovement.create({
      data: { idUser, movementType: 'TRANSFERT', ...data },
      select: movementSelect,
    });
  }
}
