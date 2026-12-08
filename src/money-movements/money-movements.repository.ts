import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  movementSelect,
  type MovementRecord,
  type MovementType,
} from './money-movements.types.js';

export type MovementFilters = {
  movementType?: MovementType;
  idCategory?: string;
  idAccount?: string;
  loggedForFrom?: Date;
  loggedForTo?: Date;
};

export type MovementCreateData = {
  idCategory?: string | null;
  idAccount?: string | null;
  movementType?: 'EXPENSE' | 'INCOME';
  title: string;
  description?: string | null;
  amount: string;
  loggedFor?: Date | null;
  loggedAt?: Date | null;
};

export type MovementUpdateData = Partial<Omit<MovementCreateData, 'idAccount'>>;

@Injectable()
export class MoneyMovementsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPage(
    idUser: string,
    filters: MovementFilters,
    page: number,
    pageSize: number,
  ): Promise<{ items: MovementRecord[]; total: number }> {
    const where = buildWhere(idUser, filters);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.moneyMovement.findMany({
        where,
        select: movementSelect,
        orderBy: [
          { loggedFor: { sort: 'desc', nulls: 'last' } },
          { loggedAt: { sort: 'desc', nulls: 'last' } },
          { id: 'desc' },
        ],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.moneyMovement.count({ where }),
    ]);

    return { items, total };
  }

  findById(idUser: string, id: string): Promise<MovementRecord | null> {
    return this.prisma.moneyMovement.findFirst({
      where: { id, idUser },
      select: movementSelect,
    });
  }

  create(idUser: string, data: MovementCreateData): Promise<MovementRecord> {
    return this.prisma.moneyMovement.create({
      data: { idUser, ...data },
      select: movementSelect,
    });
  }

  /**
   * Scopes the write to the owner in a single statement, so a concurrent
   * delete or a foreign movement cannot be updated.
   */
  async update(
    idUser: string,
    id: string,
    data: MovementUpdateData,
  ): Promise<MovementRecord | null> {
    const updated = await this.prisma.moneyMovement.updateMany({
      where: { id, idUser },
      data,
    });

    if (updated.count !== 1) {
      return null;
    }

    return this.prisma.moneyMovement.findFirst({
      where: { id, idUser },
      select: movementSelect,
    });
  }

  async delete(idUser: string, id: string): Promise<boolean> {
    const deleted = await this.prisma.moneyMovement.deleteMany({
      where: { id, idUser },
    });

    return deleted.count === 1;
  }

  async categoryBelongsToUser(idUser: string, id: string): Promise<boolean> {
    const category = await this.prisma.category.findFirst({
      where: { id, idUser },
      select: { id: true },
    });

    return category !== null;
  }

  async accountBelongsToUser(idUser: string, id: string): Promise<boolean> {
    const account = await this.prisma.account.findFirst({
      where: { id, idUser },
      select: { id: true },
    });

    return account !== null;
  }
}

function buildWhere(
  idUser: string,
  filters: MovementFilters,
): Prisma.MoneyMovementWhereInput {
  return {
    idUser,
    ...(filters.movementType ? { movementType: filters.movementType } : {}),
    ...(filters.idCategory ? { idCategory: filters.idCategory } : {}),
    ...(filters.idAccount
      ? {
          OR: [
            { idAccount: filters.idAccount },
            { idAccountSource: filters.idAccount },
          ],
        }
      : {}),
    ...(filters.loggedForFrom || filters.loggedForTo
      ? {
          loggedFor: {
            ...(filters.loggedForFrom ? { gte: filters.loggedForFrom } : {}),
            ...(filters.loggedForTo ? { lte: filters.loggedForTo } : {}),
          },
        }
      : {}),
  };
}
