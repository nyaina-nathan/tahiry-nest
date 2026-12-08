import { BadRequestException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';
import { PasswordResetService } from './password-reset.service.js';
import type { PasswordResetTokensRepository } from './password-reset-tokens.repository.js';
import type { UsersRepository } from './users.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const TOKEN = 'a'.repeat(64);

function hash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

describe('PasswordResetService', () => {
  let tokens: {
    create: ReturnType<typeof vi.fn>;
    findValid: ReturnType<typeof vi.fn>;
    consumeAndUpdatePassword: ReturnType<typeof vi.fn>;
  };
  let users: { findPublicByEmail: ReturnType<typeof vi.fn> };
  let service: PasswordResetService;

  beforeEach(() => {
    tokens = {
      create: vi.fn(),
      findValid: vi.fn(),
      consumeAndUpdatePassword: vi.fn(),
    };
    users = { findPublicByEmail: vi.fn() };
    service = new PasswordResetService(
      tokens as unknown as PasswordResetTokensRepository,
      users as unknown as UsersRepository,
    );
  });

  describe('requestReset', () => {
    it('stores a hashed token with a five-minute expiry for a known email', async () => {
      users.findPublicByEmail.mockResolvedValue({ id: USER_ID });
      const before = Date.now();

      await service.requestReset('alice@example.com');

      expect(tokens.create).toHaveBeenCalledTimes(1);
      const [idUser, tokenHash, expiresAt] = tokens.create.mock.calls[0];

      expect(idUser).toBe(USER_ID);
      expect(tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(expiresAt.getTime()).toBeGreaterThanOrEqual(before + 4 * 60_000);
      expect(expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
    });

    it('does nothing for an unknown email', async () => {
      users.findPublicByEmail.mockResolvedValue(null);

      await service.requestReset('nobody@example.com');

      expect(tokens.create).not.toHaveBeenCalled();
    });
  });

  describe('confirm', () => {
    it('returns true for a valid stored token', async () => {
      tokens.findValid.mockResolvedValue({ id: 'token-id', idUser: USER_ID });

      await expect(service.confirm(TOKEN)).resolves.toBe(true);
      expect(tokens.findValid).toHaveBeenCalledWith(
        hash(TOKEN),
        expect.any(Date),
      );
    });

    it('returns false for a malformed token without querying', async () => {
      await expect(service.confirm('too-short')).resolves.toBe(false);
      expect(tokens.findValid).not.toHaveBeenCalled();
    });

    it('returns false when the token is missing or no longer valid', async () => {
      await expect(service.confirm(undefined)).resolves.toBe(false);

      tokens.findValid.mockResolvedValue(null);
      await expect(service.confirm(TOKEN)).resolves.toBe(false);
    });
  });

  describe('change', () => {
    it('hashes the new password and consumes the token atomically', async () => {
      const record = { id: 'token-id', idUser: USER_ID };
      tokens.findValid.mockResolvedValue(record);
      tokens.consumeAndUpdatePassword.mockResolvedValue(true);

      await service.change(TOKEN, 'new-password-123');

      const [token, tokenHash, passwordHash, usedAt] =
        tokens.consumeAndUpdatePassword.mock.calls[0];

      expect(token).toBe(record);
      expect(tokenHash).toBe(hash(TOKEN));
      expect(usedAt).toBeInstanceOf(Date);
      await expect(
        bcrypt.compare('new-password-123', passwordHash),
      ).resolves.toBe(true);
    });

    it('rejects a malformed token without querying', async () => {
      await expect(
        service.change('bad-token', 'new-password-123'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tokens.findValid).not.toHaveBeenCalled();
    });

    it('rejects an unknown or expired token', async () => {
      tokens.findValid.mockResolvedValue(null);

      await expect(
        service.change(TOKEN, 'new-password-123'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tokens.consumeAndUpdatePassword).not.toHaveBeenCalled();
    });

    it('rejects when another request consumed the token first', async () => {
      tokens.findValid.mockResolvedValue({ id: 'token-id', idUser: USER_ID });
      tokens.consumeAndUpdatePassword.mockResolvedValue(false);

      await expect(
        service.change(TOKEN, 'new-password-123'),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
