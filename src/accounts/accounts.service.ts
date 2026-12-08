import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUuid } from '../common/uuid.js';
import { AccountsRepository } from './accounts.repository.js';
import type {
  AccountCreatePayload,
  AccountPatchPayload,
} from './accounts.schemas.js';
import {
  toPublicAccount,
  type AccountRecord,
  type PublicAccount,
} from './accounts.types.js';

@Injectable()
export class AccountsService {
  constructor(private readonly accounts: AccountsRepository) {}

  async list(userId: string): Promise<PublicAccount[]> {
    const accounts = await this.accounts.findAll(userId);

    return accounts.map(toPublicAccount);
  }

  async create(
    userId: string,
    payload: AccountCreatePayload,
  ): Promise<PublicAccount> {
    const existing = await this.accounts.findByName(userId, payload.name);

    if (existing) {
      throw nameConflict();
    }

    const account = await this.accounts.create(userId, payload.name);

    return toPublicAccount(account);
  }

  async get(userId: string, id: string): Promise<PublicAccount> {
    return toPublicAccount(await this.findOwned(userId, id));
  }

  async update(
    userId: string,
    id: string,
    payload: AccountPatchPayload,
  ): Promise<PublicAccount> {
    const current = await this.findOwned(userId, id);

    if (payload.name !== current.name) {
      const existing = await this.accounts.findByName(userId, payload.name, id);

      if (existing) {
        throw nameConflict();
      }
    }

    const account = await this.accounts.update(userId, id, payload.name);

    if (!account) {
      throw notFound();
    }

    return toPublicAccount(account);
  }

  async remove(userId: string, id: string): Promise<void> {
    assertUuid(id);

    const result = await this.accounts.delete(userId, id);

    if (result === 'not_found') {
      throw notFound();
    }

    if (result === 'last_account') {
      throw lastAccountConflict();
    }
  }

  private async findOwned(userId: string, id: string): Promise<AccountRecord> {
    assertUuid(id);

    const account = await this.accounts.findById(userId, id);

    if (!account) {
      throw notFound();
    }

    return account;
  }
}

/** A malformed id cannot match a row, so it answers 404 like a missing one. */
function assertUuid(id: string): void {
  if (!isUuid(id)) {
    throw notFound();
  }
}

function nameConflict(): ConflictException {
  return new ConflictException('An account with this name already exists.');
}

function lastAccountConflict(): ConflictException {
  return new ConflictException('The last account cannot be deleted.');
}

function notFound(): NotFoundException {
  return new NotFoundException('Account not found.');
}
