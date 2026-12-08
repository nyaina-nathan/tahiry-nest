import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  toPublicMovement,
  type PublicMovement,
} from '../money-movements/money-movements.types.js';
import type { TransferPayload } from './transfer.schemas.js';
import { TransfersRepository } from './transfers.repository.js';

@Injectable()
export class TransfersService {
  constructor(private readonly transfers: TransfersRepository) {}

  async create(
    userId: string,
    payload: TransferPayload,
  ): Promise<PublicMovement> {
    const accounts = await this.transfers.findAccounts(userId, [
      payload.id_account_source,
      payload.id_account,
    ]);

    if (accounts.length !== 2) {
      throw new NotFoundException('Account not found.');
    }

    const balance = await this.transfers.sourceBalance(
      userId,
      payload.id_account_source,
    );

    if (!balance.gte(payload.amount)) {
      throw new ConflictException(
        'The source account does not have enough funds for this transfer.',
      );
    }

    const destination = accounts.find(
      (account) => account.id === payload.id_account,
    );

    const movement = await this.transfers.create(userId, {
      idAccount: payload.id_account,
      idAccountSource: payload.id_account_source,
      amount: payload.amount,
      title: payload.title ?? `Transfer to ${destination?.name ?? ''}`,
      description: payload.description ?? null,
      ...(payload.logged_for !== undefined
        ? {
            loggedFor:
              payload.logged_for === null ? null : toDate(payload.logged_for),
          }
        : {}),
      ...(payload.logged_at !== undefined
        ? {
            loggedAt:
              payload.logged_at === null ? null : new Date(payload.logged_at),
          }
        : {}),
    });

    return toPublicMovement(movement);
  }
}

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
