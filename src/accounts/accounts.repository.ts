import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { accountSelect, type AccountRecord } from './accounts.types.js';

export type DeleteAccountResult = 'deleted' | 'not_found' | 'last_account';

@Injectable()
export class AccountsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(idUser: string): Promise<AccountRecord[]> {
    return this.prisma.account.findMany({
      where: { idUser },
      select: accountSelect,
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  }

  findById(idUser: string, id: string): Promise<AccountRecord | null> {
    return this.prisma.account.findFirst({
      where: { id, idUser },
      select: accountSelect,
    });
  }

  /** Case-insensitive existence check for the API's per-user name rule. */
  findByName(
    idUser: string,
    name: string,
    excludeId?: string,
  ): Promise<{ id: string } | null> {
    return this.prisma.account.findFirst({
      where: {
        idUser,
        name: { equals: name, mode: 'insensitive' },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
  }

  create(idUser: string, name: string): Promise<AccountRecord> {
    return this.prisma.account.create({
      data: { idUser, name },
      select: accountSelect,
    });
  }

  /**
   * Scopes the write to the owner in a single statement, so a concurrent
   * delete or a foreign account cannot be updated.
   */
  async update(
    idUser: string,
    id: string,
    name: string,
  ): Promise<AccountRecord | null> {
    const updated = await this.prisma.account.updateMany({
      where: { id, idUser },
      data: { name },
    });

    if (updated.count !== 1) {
      return null;
    }

    return this.prisma.account.findFirst({
      where: { id, idUser },
      select: accountSelect,
    });
  }

  /**
   * Deletes only when the account belongs to the user and is not their last
   * one. Ownership and the remaining count are checked in one transaction.
   */
  delete(idUser: string, id: string): Promise<DeleteAccountResult> {
    return this.prisma.$transaction(async (transaction) => {
      const owned = await transaction.account.findFirst({
        where: { id, idUser },
        select: { id: true },
      });

      if (!owned) {
        return 'not_found' as const;
      }

      const count = await transaction.account.count({ where: { idUser } });

      if (count <= 1) {
        return 'last_account' as const;
      }

      await transaction.account.delete({ where: { id } });

      return 'deleted' as const;
    });
  }
}
