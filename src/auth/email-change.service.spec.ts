import {
  BadRequestException,
  ConflictException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import type { EmailService } from '../email/email.service.js';
import type { AuthService } from './auth.service.js';
import { EmailChangeService } from './email-change.service.js';
import type { UsersRepository } from './users.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const TOKEN = 'b'.repeat(64);
const APP_URL = 'https://app.example.com';

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

describe('EmailChangeService', () => {
  let auth: { getWithPasswordById: ReturnType<typeof vi.fn> };
  let users: {
    emailExists: ReturnType<typeof vi.fn>;
    savePendingEmail: ReturnType<typeof vi.fn>;
    clearPendingEmail: ReturnType<typeof vi.fn>;
    applyEmailChange: ReturnType<typeof vi.fn>;
  };
  let email: {
    sendEmailChangeConfirmation: ReturnType<typeof vi.fn>;
    sendEmailChangedNotice: ReturnType<typeof vi.fn>;
  };
  let service: EmailChangeService;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash('current-password', 4);
  });

  beforeEach(() => {
    auth = { getWithPasswordById: vi.fn() };
    users = {
      emailExists: vi.fn(),
      savePendingEmail: vi.fn(),
      clearPendingEmail: vi.fn(),
      applyEmailChange: vi.fn(),
    };
    email = {
      sendEmailChangeConfirmation: vi.fn(),
      sendEmailChangedNotice: vi.fn(),
    };
    email.sendEmailChangeConfirmation.mockResolvedValue(undefined);
    email.sendEmailChangedNotice.mockResolvedValue(undefined);
    service = new EmailChangeService(
      auth as unknown as AuthService,
      users as unknown as UsersRepository,
      email as unknown as EmailService,
      new ConfigService({ APP_URL }),
    );
  });

  describe('request', () => {
    it('rejects a wrong current password', async () => {
      auth.getWithPasswordById.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        passwordHash,
      });

      await expect(
        service.request(USER_ID, {
          newEmail: 'new@example.com',
          currentPassword: 'wrong-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(users.savePendingEmail).not.toHaveBeenCalled();
      expect(email.sendEmailChangeConfirmation).not.toHaveBeenCalled();
    });

    it('rejects an email that is already registered', async () => {
      auth.getWithPasswordById.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        passwordHash,
      });
      users.emailExists.mockResolvedValue(true);

      await expect(
        service.request(USER_ID, {
          newEmail: 'taken@example.com',
          currentPassword: 'current-password',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(users.savePendingEmail).not.toHaveBeenCalled();
      expect(email.sendEmailChangeConfirmation).not.toHaveBeenCalled();
    });

    it('stores the pending email with a hashed token and ten-minute expiry', async () => {
      auth.getWithPasswordById.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        passwordHash,
      });
      users.emailExists.mockResolvedValue(false);
      const before = Date.now();

      await service.request(USER_ID, {
        newEmail: 'new@example.com',
        currentPassword: 'current-password',
      });

      expect(users.savePendingEmail).toHaveBeenCalledTimes(1);
      const [id, pendingEmail, tokenHash, expiresAt] =
        users.savePendingEmail.mock.calls[0];

      expect(id).toBe(USER_ID);
      expect(pendingEmail).toBe('new@example.com');
      expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + 9 * 60_000);
      expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 10 * 60_000);
    });

    it('emails a confirmation link to the new address', async () => {
      auth.getWithPasswordById.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        passwordHash,
      });
      users.emailExists.mockResolvedValue(false);

      await service.request(USER_ID, {
        newEmail: 'new@example.com',
        currentPassword: 'current-password',
      });

      expect(email.sendEmailChangeConfirmation).toHaveBeenCalledTimes(1);
      const [to, confirmationUrl] =
        email.sendEmailChangeConfirmation.mock.calls[0];
      expect(to).toBe('new@example.com');
      expect(confirmationUrl).toMatch(
        /^https:\/\/app\.example\.com\/api\/auth\/email-change\/confirm\?token=[a-f0-9]{64}$/,
      );
    });

    it('clears the pending change when email delivery fails', async () => {
      auth.getWithPasswordById.mockResolvedValue({
        id: USER_ID,
        email: 'alice@example.com',
        passwordHash,
      });
      users.emailExists.mockResolvedValue(false);
      email.sendEmailChangeConfirmation.mockRejectedValue(
        new Error('Email provider unavailable'),
      );

      await expect(
        service.request(USER_ID, {
          newEmail: 'new@example.com',
          currentPassword: 'current-password',
        }),
      ).rejects.toThrow('Email provider unavailable');

      expect(users.clearPendingEmail).toHaveBeenCalledWith(
        USER_ID,
        expect.stringMatching(/^[a-f0-9]{64}$/),
      );
    });
  });

  describe('confirm', () => {
    it('applies a confirmed change and notifies the previous address', async () => {
      users.applyEmailChange.mockResolvedValue({
        status: 'confirmed',
        previousEmail: 'alice@example.com',
        newEmail: 'new@example.com',
      });

      await expect(service.confirm(TOKEN)).resolves.toBeUndefined();
      expect(users.applyEmailChange).toHaveBeenCalledWith(
        hash(TOKEN),
        expect.any(Date),
      );
      expect(email.sendEmailChangedNotice).toHaveBeenCalledWith(
        'alice@example.com',
        'new@example.com',
      );
    });

    it('rejects a malformed token without querying', async () => {
      await expect(service.confirm('bad-token')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(users.applyEmailChange).not.toHaveBeenCalled();
    });

    it('rejects an invalid or expired token', async () => {
      users.applyEmailChange.mockResolvedValue({ status: 'expired' });

      await expect(service.confirm(TOKEN)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(email.sendEmailChangedNotice).not.toHaveBeenCalled();
    });

    it('keeps the change successful when the old-address notice fails', async () => {
      const loggerError = vi
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});
      users.applyEmailChange.mockResolvedValue({
        status: 'confirmed',
        previousEmail: 'alice@example.com',
        newEmail: 'new@example.com',
      });
      email.sendEmailChangedNotice.mockRejectedValue(
        new Error('Email provider unavailable'),
      );

      await expect(service.confirm(TOKEN)).resolves.toBeUndefined();

      expect(loggerError).toHaveBeenCalledWith(
        expect.stringContaining('old-address notification failed'),
      );
      loggerError.mockRestore();
    });
  });
});
