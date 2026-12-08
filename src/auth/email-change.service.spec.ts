import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import type { AuthService } from './auth.service.js';
import { EmailChangeService } from './email-change.service.js';
import type { UsersRepository } from './users.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const TOKEN = 'b'.repeat(64);

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

describe('EmailChangeService', () => {
  let auth: { getWithPasswordById: ReturnType<typeof vi.fn> };
  let users: {
    emailExists: ReturnType<typeof vi.fn>;
    savePendingEmail: ReturnType<typeof vi.fn>;
    applyEmailChange: ReturnType<typeof vi.fn>;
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
      applyEmailChange: vi.fn(),
    };
    service = new EmailChangeService(
      auth as unknown as AuthService,
      users as unknown as UsersRepository,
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
  });

  describe('confirm', () => {
    it('applies a confirmed change', async () => {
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
    });
  });
});
