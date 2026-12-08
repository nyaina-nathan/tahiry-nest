import { ConflictException, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { Prisma } from '../generated/prisma/client.js';
import { AuthService } from './auth.service.js';
import type { UserRecord, UserWithPassword } from './auth.types.js';
import type { TokenService } from './token.service.js';
import type { UsersRepository } from './users.repository.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const PASSWORD = 'password123';

const user: UserRecord = {
  id: USER_ID,
  username: 'alice',
  email: 'alice@example.com',
  currency: 'USD',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('AuthService', () => {
  let users: {
    createWithDefaultAccount: ReturnType<typeof vi.fn>;
    findCredentialsByEmail: ReturnType<typeof vi.fn>;
    findPublicById: ReturnType<typeof vi.fn>;
    findWithPasswordById: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };
  let tokens: { issue: ReturnType<typeof vi.fn> };
  let service: AuthService;
  let passwordHash: string;

  beforeAll(async () => {
    passwordHash = await bcrypt.hash(PASSWORD, 4);
  });

  beforeEach(() => {
    users = {
      createWithDefaultAccount: vi.fn(),
      findCredentialsByEmail: vi.fn(),
      findPublicById: vi.fn(),
      findWithPasswordById: vi.fn(),
      update: vi.fn(),
    };
    tokens = { issue: vi.fn().mockResolvedValue('signed-token') };
    service = new AuthService(
      users as unknown as UsersRepository,
      tokens as unknown as TokenService,
    );
  });

  describe('register', () => {
    it('hashes the password, returns the public user and issues a token', async () => {
      users.createWithDefaultAccount.mockResolvedValue(user);

      const result = await service.register({
        username: 'alice',
        email: 'alice@example.com',
        password: PASSWORD,
        currency: 'USD',
      });

      expect(result).toEqual({
        user: {
          id: USER_ID,
          username: 'alice',
          email: 'alice@example.com',
          currency: 'USD',
          created_at: user.createdAt,
        },
        token: 'signed-token',
      });
      expect(tokens.issue).toHaveBeenCalledWith(USER_ID);

      const data = users.createWithDefaultAccount.mock.calls[0][0];
      expect(data).not.toHaveProperty('password');
      await expect(bcrypt.compare(PASSWORD, data.passwordHash)).resolves.toBe(
        true,
      );
    });

    it('maps a unique violation to 409', async () => {
      users.createWithDefaultAccount.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.register({
          username: 'alice',
          email: 'alice@example.com',
          password: PASSWORD,
          currency: 'USD',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('login', () => {
    it('returns the user and a token for valid credentials', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        ...user,
        passwordHash,
      } satisfies UserWithPassword);

      const result = await service.login({
        email: 'alice@example.com',
        password: PASSWORD,
      });

      expect(result.user.email).toBe('alice@example.com');
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.token).toBe('signed-token');
    });

    it('rejects a wrong password', async () => {
      users.findCredentialsByEmail.mockResolvedValue({
        ...user,
        passwordHash,
      } satisfies UserWithPassword);

      await expect(
        service.login({ email: 'alice@example.com', password: 'wrong-pass' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an unknown email', async () => {
      users.findCredentialsByEmail.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@example.com', password: PASSWORD }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('getById', () => {
    it('returns the public user', async () => {
      users.findPublicById.mockResolvedValue(user);

      await expect(service.getById(USER_ID)).resolves.toEqual({
        id: USER_ID,
        username: 'alice',
        email: 'alice@example.com',
        currency: 'USD',
        created_at: user.createdAt,
      });
    });

    it('rejects an unknown user', async () => {
      users.findPublicById.mockResolvedValue(null);

      await expect(service.getById(USER_ID)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejects a non-UUID id without querying the database', async () => {
      await expect(service.getById('not-a-uuid')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(users.findPublicById).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('returns the updated public user', async () => {
      users.findPublicById.mockResolvedValue(user);
      users.update.mockResolvedValue({ ...user, username: 'alice2' });

      const result = await service.update(USER_ID, { username: 'alice2' });

      expect(result.username).toBe('alice2');
      expect(users.update).toHaveBeenCalledWith(USER_ID, {
        username: 'alice2',
      });
    });
  });

  describe('getWithPasswordById', () => {
    it('returns the password hash for the email-change flow', async () => {
      users.findWithPasswordById.mockResolvedValue({
        ...user,
        passwordHash,
      });

      const result = await service.getWithPasswordById(USER_ID);

      expect(result.passwordHash).toBe(passwordHash);
    });
  });
});
