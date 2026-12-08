import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { resolveAppUrl } from '../email/app-url.js';
import { EmailService } from '../email/email.service.js';
import { AuthService } from './auth.service.js';
import { EMAIL_CHANGE_TOKEN_TTL_MS } from './auth.constants.js';
import type { EmailChangePayload } from './auth.schemas.js';
import { UsersRepository } from './users.repository.js';

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

export function createEmailChangeToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashEmailChangeToken(token: string): string {
  return createHash('sha256').update(token.toLowerCase()).digest('hex');
}

@Injectable()
export class EmailChangeService {
  private readonly logger = new Logger(EmailChangeService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersRepository,
    private readonly email: EmailService,
    private readonly config: ConfigService,
  ) {}

  async request(userId: string, payload: EmailChangePayload): Promise<void> {
    const user = await this.auth.getWithPasswordById(userId);
    const passwordMatches = await bcrypt.compare(
      payload.currentPassword,
      user.passwordHash,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    if (await this.users.emailExists(payload.newEmail)) {
      throw new ConflictException('Email is already registered.');
    }

    const token = createEmailChangeToken();
    const tokenHash = hashEmailChangeToken(token);
    const confirmationUrl = new URL(
      '/api/auth/email-change/confirm',
      resolveAppUrl(this.config),
    );
    confirmationUrl.searchParams.set('token', token);

    await this.users.savePendingEmail(
      user.id,
      payload.newEmail,
      tokenHash,
      new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_MS),
    );

    // TODO(mobile): the link in this email lands on the web confirmation route,
    // which redirects into the web app. Mobile clients need a deep link or an
    // app-compatible confirmation flow.
    try {
      await this.email.sendEmailChangeConfirmation(
        payload.newEmail,
        confirmationUrl.toString(),
      );
    } catch (error) {
      try {
        await this.users.clearPendingEmail(user.id, tokenHash);
      } catch (cleanupError) {
        this.logger.error(
          `Failed to clear an unsent email change request for user ${user.id}: ${formatError(cleanupError)}`,
        );
      }

      throw error;
    }
  }

  async confirm(token: string | undefined): Promise<void> {
    if (!token || !TOKEN_PATTERN.test(token)) {
      throw invalidToken();
    }

    const result = await this.users.applyEmailChange(
      hashEmailChangeToken(token),
      new Date(),
    );

    if (result.status !== 'confirmed') {
      throw invalidToken();
    }

    try {
      await this.email.sendEmailChangedNotice(
        result.previousEmail,
        result.newEmail,
      );
    } catch (error) {
      this.logger.error(
        `Email changed, but the old-address notification failed: ${formatError(error)}`,
      );
    }
  }
}

function invalidToken(): BadRequestException {
  return new BadRequestException(
    'The email change token is invalid, expired, or has already been used.',
  );
}

function formatError(error: unknown): string {
  return error instanceof Error
    ? (error.stack ?? error.message)
    : String(error);
}
