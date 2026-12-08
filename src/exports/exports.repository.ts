import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const movementExportSelect = {
  idCategory: true,
  idAccount: true,
  idAccountSource: true,
  title: true,
  movementType: true,
  amount: true,
  loggedFor: true,
} satisfies Prisma.MoneyMovementSelect;

export type ExportMovement = Prisma.MoneyMovementGetPayload<{
  select: typeof movementExportSelect;
}>;

@Injectable()
export class ExportsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findMovements(
    idUser: string,
    from?: Date,
    to?: Date,
  ): Promise<ExportMovement[]> {
    return this.prisma.moneyMovement.findMany({
      where: {
        idUser,
        ...(from || to
          ? {
              loggedFor: {
                ...(from ? { gte: from } : {}),
                ...(to ? { lte: to } : {}),
              },
            }
          : {}),
      },
      orderBy: [{ loggedFor: 'asc' }, { loggedAt: 'asc' }, { id: 'asc' }],
      select: movementExportSelect,
    });
  }

  findCategoryNames(
    idUser: string,
    ids: string[],
  ): Promise<{ id: string; catName: string }[]> {
    return this.prisma.category.findMany({
      where: { idUser, id: { in: ids } },
      select: { id: true, catName: true },
    });
  }

  findAccountNames(
    idUser: string,
    ids: string[],
  ): Promise<{ id: string; name: string }[]> {
    return this.prisma.account.findMany({
      where: { idUser, id: { in: ids } },
      select: { id: true, name: true },
    });
  }
}
