import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  categorySelect,
  type CategoryRecord,
  type CategoryType,
} from './categories.types.js';

export type CategoryCreateData = {
  catType?: CategoryType;
  catName: string;
};

export type CategoryUpdateData = {
  catType?: CategoryType;
  catName?: string;
};

@Injectable()
export class CategoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAll(idUser: string, catType?: CategoryType): Promise<CategoryRecord[]> {
    return this.prisma.category.findMany({
      where: { idUser, ...(catType ? { catType } : {}) },
      select: categorySelect,
      orderBy: { catName: 'asc' },
    });
  }

  findById(idUser: string, id: string): Promise<CategoryRecord | null> {
    return this.prisma.category.findFirst({
      where: { id, idUser },
      select: categorySelect,
    });
  }

  create(idUser: string, data: CategoryCreateData): Promise<CategoryRecord> {
    return this.prisma.category.create({
      data: { idUser, ...data },
      select: categorySelect,
    });
  }

  /**
   * Scopes the write to the owner in a single statement, so a concurrent
   * delete or a foreign category cannot be updated.
   */
  async update(
    idUser: string,
    id: string,
    data: CategoryUpdateData,
  ): Promise<CategoryRecord | null> {
    const updated = await this.prisma.category.updateMany({
      where: { id, idUser },
      data,
    });

    if (updated.count !== 1) {
      return null;
    }

    return this.prisma.category.findFirst({
      where: { id, idUser },
      select: categorySelect,
    });
  }

  /** Returns `false` when no category with that id belongs to the user. */
  async delete(idUser: string, id: string): Promise<boolean> {
    const deleted = await this.prisma.category.deleteMany({
      where: { id, idUser },
    });

    return deleted.count === 1;
  }
}
