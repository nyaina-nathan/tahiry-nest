import { Injectable, NotFoundException } from '@nestjs/common';
import { CategoriesRepository } from './categories.repository.js';
import type {
  CategoryCreatePayload,
  CategoryListQuery,
  CategoryPatchPayload,
} from './categories.schemas.js';
import {
  toPublicCategory,
  type CategoryRecord,
  type PublicCategory,
} from './categories.types.js';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class CategoriesService {
  constructor(private readonly categories: CategoriesRepository) {}

  async list(
    userId: string,
    query: CategoryListQuery,
  ): Promise<PublicCategory[]> {
    const categories = await this.categories.findAll(userId, query.cat_type);

    return categories.map(toPublicCategory);
  }

  async create(
    userId: string,
    payload: CategoryCreatePayload,
  ): Promise<PublicCategory> {
    const category = await this.categories.create(userId, {
      ...(payload.cat_type !== undefined ? { catType: payload.cat_type } : {}),
      catName: payload.cat_name,
    });

    return toPublicCategory(category);
  }

  async get(userId: string, id: string): Promise<PublicCategory> {
    return toPublicCategory(await this.findOwned(userId, id));
  }

  async update(
    userId: string,
    id: string,
    payload: CategoryPatchPayload,
  ): Promise<PublicCategory> {
    assertUuid(id);

    const category = await this.categories.update(userId, id, {
      ...(payload.cat_type !== undefined ? { catType: payload.cat_type } : {}),
      ...(payload.cat_name !== undefined ? { catName: payload.cat_name } : {}),
    });

    if (!category) {
      throw notFound();
    }

    return toPublicCategory(category);
  }

  async remove(userId: string, id: string): Promise<void> {
    assertUuid(id);

    const deleted = await this.categories.delete(userId, id);

    if (!deleted) {
      throw notFound();
    }
  }

  private async findOwned(userId: string, id: string): Promise<CategoryRecord> {
    assertUuid(id);

    const category = await this.categories.findById(userId, id);

    if (!category) {
      throw notFound();
    }

    return category;
  }
}

/** A malformed id cannot match a row, so it answers 404 like a missing one. */
function assertUuid(id: string): void {
  if (!UUID_PATTERN.test(id)) {
    throw notFound();
  }
}

function notFound(): NotFoundException {
  return new NotFoundException('Category not found.');
}
