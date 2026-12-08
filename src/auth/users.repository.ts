import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  publicUserSelect,
  type UserRecord,
  type UserWithPassword,
} from './auth.types.js';

const CLEAR_PENDING_EMAIL = {
  pendingEmail: null,
  emailChangeTokenHash: null,
  emailChangeExpiresAt: null,
} as const;

export type EmailChangeResult =
  | { status: 'invalid' }
  | { status: 'expired' }
  | { status: 'confirmed'; previousEmail: string; newEmail: string };

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPublicByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: publicUserSelect,
    });
  }

  findCredentialsByEmail(email: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: { ...publicUserSelect, passwordHash: true },
    });
  }

  findPublicById(id: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
  }

  findWithPasswordById(id: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { ...publicUserSelect, passwordHash: true },
    });
  }

  async emailExists(email: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    return user !== null;
  }

  createWithDefaultAccount(data: {
    username: string;
    email: string;
    passwordHash: string;
    currency: string;
  }): Promise<UserRecord> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data,
        select: publicUserSelect,
      });

      await transaction.account.create({
        data: { idUser: user.id, name: 'cash' },
      });

      return user;
    });
  }

  update(
    id: string,
    data: { username?: string; currency?: string },
  ): Promise<UserRecord> {
    return this.prisma.user.update({
      where: { id },
      data,
      select: publicUserSelect,
    });
  }

  async savePendingEmail(
    id: string,
    pendingEmail: string,
    emailChangeTokenHash: string,
    emailChangeExpiresAt: Date,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: {
        pendingEmail,
        emailChangeTokenHash,
        emailChangeExpiresAt,
      },
    });
  }

  async clearPendingEmail(id: string, tokenHash: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id, emailChangeTokenHash: tokenHash },
      data: CLEAR_PENDING_EMAIL,
    });
  }

  /**
   * Confirms a pending email change in one transaction. An expired token has
   * its pending fields cleared; an unknown token changes nothing.
   */
  applyEmailChange(tokenHash: string, now: Date): Promise<EmailChangeResult> {
    return this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findFirst({
        where: { emailChangeTokenHash: tokenHash },
        select: {
          id: true,
          email: true,
          pendingEmail: true,
          emailChangeExpiresAt: true,
        },
      });

      if (!user) {
        return { status: 'invalid' } as const;
      }

      const expiration = user.emailChangeExpiresAt?.getTime() ?? Number.NaN;

      if (
        !user.pendingEmail ||
        !Number.isFinite(expiration) ||
        expiration <= now.getTime()
      ) {
        await transaction.user.updateMany({
          where: { id: user.id, emailChangeTokenHash: tokenHash },
          data: CLEAR_PENDING_EMAIL,
        });

        return { status: 'expired' } as const;
      }

      const updated = await transaction.user.updateMany({
        where: {
          id: user.id,
          emailChangeTokenHash: tokenHash,
          pendingEmail: user.pendingEmail,
          emailChangeExpiresAt: { gt: now },
        },
        data: {
          email: user.pendingEmail,
          ...CLEAR_PENDING_EMAIL,
        },
      });

      if (updated.count !== 1) {
        return { status: 'invalid' } as const;
      }

      return {
        status: 'confirmed',
        previousEmail: user.email,
        newEmail: user.pendingEmail,
      } as const;
    });
  }
}
