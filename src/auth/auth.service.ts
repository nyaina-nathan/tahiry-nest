import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { isUniqueConstraintError } from '../common/prisma-errors.js';
import { PASSWORD_HASH_ROUNDS } from './auth.constants.js';
import type {
  LoginPayload,
  RegisterPayload,
  UserPatchPayload,
} from './auth.schemas.js';
import {
  toPublicUser,
  type AuthResponse,
  type PublicUser,
  type UserWithPassword,
} from './auth.types.js';
import { TokenService } from './token.service.js';
import { UsersRepository } from './users.repository.js';

/**
 * A real bcrypt hash checked when the email is unknown, so a missing account
 * takes about as long as a wrong password.
 */
const DUMMY_PASSWORD_HASH =
  '$2b$12$QW6n0xINkB56lvIDR12dK.5HnXLzxDOZzk87dXJln7LXIqRjTtI8q';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly tokens: TokenService,
  ) {}

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    const passwordHash = await bcrypt.hash(
      payload.password,
      PASSWORD_HASH_ROUNDS,
    );

    try {
      const user = await this.users.createWithDefaultAccount({
        username: payload.username,
        email: payload.email,
        passwordHash,
        currency: payload.currency,
      });

      return {
        user: toPublicUser(user),
        token: await this.tokens.issue(user.id),
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Email is already registered.');
      }

      throw error;
    }
  }

  async login(payload: LoginPayload): Promise<AuthResponse> {
    const found = await this.users.findCredentialsByEmail(payload.email);
    const passwordMatches = await bcrypt.compare(
      payload.password,
      found?.passwordHash ?? DUMMY_PASSWORD_HASH,
    );

    if (!found || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    return {
      user: toPublicUser(found),
      token: await this.tokens.issue(found.id),
    };
  }

  async getById(userId: string): Promise<PublicUser> {
    if (!UUID_PATTERN.test(userId)) {
      throw unauthorized();
    }

    const user = await this.users.findPublicById(userId);

    if (!user) {
      throw unauthorized();
    }

    return toPublicUser(user);
  }

  async update(userId: string, payload: UserPatchPayload): Promise<PublicUser> {
    await this.getById(userId);

    const user = await this.users.update(userId, payload);

    return toPublicUser(user);
  }

  async getWithPasswordById(userId: string): Promise<UserWithPassword> {
    if (!UUID_PATTERN.test(userId)) {
      throw unauthorized();
    }

    const user = await this.users.findWithPasswordById(userId);

    if (!user) {
      throw unauthorized();
    }

    return user;
  }
}

function unauthorized(): UnauthorizedException {
  return new UnauthorizedException('Authentication is missing or invalid.');
}
