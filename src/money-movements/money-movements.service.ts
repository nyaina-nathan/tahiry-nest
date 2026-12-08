import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUuid } from '../common/uuid.js';
import {
  MoneyMovementsRepository,
  type MovementCreateData,
  type MovementUpdateData,
} from './money-movements.repository.js';
import type {
  MovementCreatePayload,
  MovementListQuery,
  MovementPatchPayload,
} from './money-movements.schemas.js';
import {
  toPublicMovement,
  type MovementPage,
  type MovementRecord,
  type PublicMovement,
} from './money-movements.types.js';

@Injectable()
export class MoneyMovementsService {
  constructor(private readonly movements: MoneyMovementsRepository) {}

  async list(userId: string, query: MovementListQuery): Promise<MovementPage> {
    const { items, total } = await this.movements.findPage(
      userId,
      {
        movementType: query.movement_type,
        idCategory: query.id_category,
        idAccount: query.id_account,
        loggedForFrom: query.logged_for_from
          ? toDate(query.logged_for_from)
          : undefined,
        loggedForTo: query.logged_for_to
          ? toDate(query.logged_for_to)
          : undefined,
      },
      query.page,
      query.page_size,
    );

    return {
      items: items.map(toPublicMovement),
      page: query.page,
      page_size: query.page_size,
      total,
    };
  }

  async create(
    userId: string,
    payload: MovementCreatePayload,
  ): Promise<PublicMovement> {
    await this.assertReferencesOwned(userId, payload);

    const movement = await this.movements.create(userId, toCreateData(payload));

    return toPublicMovement(movement);
  }

  async get(userId: string, id: string): Promise<PublicMovement> {
    return toPublicMovement(await this.findOwned(userId, id));
  }

  async update(
    userId: string,
    id: string,
    payload: MovementPatchPayload,
  ): Promise<PublicMovement> {
    const current = await this.findOwned(userId, id);

    if (
      current.movementType === 'TRANSFERT' &&
      payload.movement_type !== undefined
    ) {
      throw new BadRequestException(
        'Transfers cannot be converted to another movement type.',
      );
    }

    if (payload.id_category) {
      await this.assertCategoryOwned(userId, payload.id_category);
    }

    const movement = await this.movements.update(
      userId,
      id,
      toUpdateData(payload),
    );

    if (!movement) {
      throw notFound();
    }

    return toPublicMovement(movement);
  }

  async remove(userId: string, id: string): Promise<void> {
    assertUuid(id);

    const deleted = await this.movements.delete(userId, id);

    if (!deleted) {
      throw notFound();
    }
  }

  private async findOwned(userId: string, id: string): Promise<MovementRecord> {
    assertUuid(id);

    const movement = await this.movements.findById(userId, id);

    if (!movement) {
      throw notFound();
    }

    return movement;
  }

  private async assertReferencesOwned(
    userId: string,
    payload: MovementCreatePayload,
  ): Promise<void> {
    if (payload.id_category) {
      await this.assertCategoryOwned(userId, payload.id_category);
    }

    if (payload.id_account) {
      const owned = await this.movements.accountBelongsToUser(
        userId,
        payload.id_account,
      );

      if (!owned) {
        throw new NotFoundException('Account not found.');
      }
    }
  }

  private async assertCategoryOwned(
    userId: string,
    idCategory: string,
  ): Promise<void> {
    const owned = await this.movements.categoryBelongsToUser(
      userId,
      idCategory,
    );

    if (!owned) {
      throw new NotFoundException('Category not found.');
    }
  }
}

function toCreateData(payload: MovementCreatePayload): MovementCreateData {
  return {
    idCategory: payload.id_category ?? null,
    idAccount: payload.id_account ?? null,
    ...(payload.movement_type !== undefined
      ? { movementType: payload.movement_type }
      : {}),
    title: payload.title,
    description: payload.description ?? null,
    amount: payload.amount,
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
  };
}

function toUpdateData(payload: MovementPatchPayload): MovementUpdateData {
  const data: MovementUpdateData = {};

  if (payload.id_category !== undefined) {
    data.idCategory = payload.id_category;
  }

  if (payload.movement_type !== undefined) {
    data.movementType = payload.movement_type;
  }

  if (payload.title !== undefined) {
    data.title = payload.title;
  }

  if (payload.description !== undefined) {
    data.description = payload.description;
  }

  if (payload.amount !== undefined) {
    data.amount = payload.amount;
  }

  if (payload.logged_for !== undefined) {
    data.loggedFor =
      payload.logged_for === null ? null : toDate(payload.logged_for);
  }

  if (payload.logged_at !== undefined) {
    data.loggedAt =
      payload.logged_at === null ? null : new Date(payload.logged_at);
  }

  return data;
}

function toDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** A malformed id cannot match a row, so it answers 404 like a missing one. */
function assertUuid(id: string): void {
  if (!isUuid(id)) {
    throw notFound();
  }
}

function notFound(): NotFoundException {
  return new NotFoundException('Money movement not found.');
}
