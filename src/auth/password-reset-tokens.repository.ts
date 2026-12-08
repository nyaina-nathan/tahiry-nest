import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export type PasswordResetTokenRecord = {
  id: string;
  idUser: string;
};

@Injectable()
export class PasswordResetTokensRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    idUser: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.passwordResetToken.create({
      data: { idUser, tokenHash, expiresAt },
    });
  }

  async delete(idUser: string, tokenHash: string): Promise<void> {
    await this.prisma.passwordResetToken.deleteMany({
      where: { idUser, tokenHash },
    });
  }

  findValid(
    tokenHash: string,
    now: Date,
  ): Promise<PasswordResetTokenRecord | null> {
    return this.prisma.passwordResetToken.findFirst({
      where: { tokenHash, usedAt: null, expiresAt: { gt: now } },
      select: { id: true, idUser: true },
    });
  }

  /**
   * Marks the token used and updates the password in one transaction. Returns
   * `false` when another request consumed the token first.
   */
  consumeAndUpdatePassword(
    token: PasswordResetTokenRecord,
    tokenHash: string,
    passwordHash: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const consumed = await transaction.passwordResetToken.updateMany({
        where: {
          id: token.id,
          idUser: token.idUser,
          tokenHash,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        return false;
      }

      await transaction.user.update({
        where: { id: token.idUser },
        data: { passwordHash },
      });

      return true;
    });
  }
}
