import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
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
  constructor(
    private readonly auth: AuthService,
    private readonly users: UsersRepository,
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

    await this.users.savePendingEmail(
      user.id,
      payload.newEmail,
      hashEmailChangeToken(token),
      new Date(Date.now() + EMAIL_CHANGE_TOKEN_TTL_MS),
    );

    // TODO(email): send the confirmation link
    // `/api/auth/email-change/confirm?token=<token>` to `payload.newEmail`
    // with Resend once RESEND_API_KEY and EMAIL_FROM are configured.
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

    // TODO(email): notify `result.previousEmail` that the account email changed
    // to `result.newEmail` with Resend once email is configured.
  }
}

function invalidToken(): BadRequestException {
  return new BadRequestException(
    'The email change token is invalid, expired, or has already been used.',
  );
}
