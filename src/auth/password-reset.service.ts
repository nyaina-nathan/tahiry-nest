import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { resolveAppUrl } from '../email/app-url.js';
import { EmailService } from '../email/email.service.js';
import {
  PASSWORD_HASH_ROUNDS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from './auth.constants.js';
import { PasswordResetTokensRepository } from './password-reset-tokens.repository.js';
import { UsersRepository } from './users.repository.js';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/;

export function createPasswordResetToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashPasswordResetToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly tokens: PasswordResetTokensRepository,
    private readonly users: UsersRepository,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Always resolves, whether or not the email is registered, so the endpoint
   * cannot be used to enumerate accounts.
   */
  async requestReset(email: string): Promise<void> {
    const user = await this.users.findPublicByEmail(email);

    if (!user) return;

    const token = createPasswordResetToken();
    const tokenHash = hashPasswordResetToken(token);
    const confirmationUrl = new URL(
      '/api/auth/password-change/confirm',
      resolveAppUrl(this.config),
    );
    confirmationUrl.searchParams.set('token', token);

    await this.tokens.create(
      user.id,
      tokenHash,
      new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
    );

    // TODO(mobile): the link in this email lands on the web confirmation route,
    // which redirects into the web app. Mobile clients need a deep link or an
    // app-compatible confirmation flow.
    try {
      await this.email.sendPasswordReset(
        user.email,
        confirmationUrl.toString(),
      );
    } catch (error) {
      try {
        await this.tokens.delete(user.id, tokenHash);
      } catch (cleanupError) {
        this.logger.error(
          `Failed to remove an unsent password reset token for user ${user.id}: ${formatError(cleanupError)}`,
        );
      }

      throw error;
    }
  }

  async confirm(token: string | undefined): Promise<boolean> {
    if (!token || !TOKEN_PATTERN.test(token)) return false;

    const record = await this.tokens.findValid(
      hashPasswordResetToken(token),
      new Date(),
    );

    return record !== null;
  }

  async change(token: string, newPassword: string): Promise<void> {
    if (!TOKEN_PATTERN.test(token)) {
      throw invalidToken();
    }

    const tokenHash = hashPasswordResetToken(token);
    const record = await this.tokens.findValid(tokenHash, new Date());

    if (!record) {
      throw invalidToken();
    }

    const passwordHash = await bcrypt.hash(newPassword, PASSWORD_HASH_ROUNDS);
    const consumed = await this.tokens.consumeAndUpdatePassword(
      record,
      tokenHash,
      passwordHash,
      new Date(),
    );

    if (!consumed) {
      throw invalidToken();
    }
  }
}

function invalidToken(): BadRequestException {
  return new BadRequestException(
    'The password reset token is invalid, expired, or has already been used.',
  );
}

function formatError(error: unknown): string {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}
