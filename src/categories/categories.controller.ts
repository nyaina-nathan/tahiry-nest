import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AUTH_RATE_LIMITS } from '../auth/rate-limit/rate-limit.policies.js';
import { RateLimitScope } from '../auth/rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from '../auth/token.service.js';
import type {
  CategoryCreatePayload,
  CategoryListQuery,
  CategoryPatchPayload,
} from './categories.schemas.js';
import {
  categoryCreateSchema,
  categoryListQuerySchema,
  categoryPatchSchema,
} from './categories.schemas.js';
import { CategoriesService } from './categories.service.js';
import type { PublicCategory } from './categories.types.js';

const READ_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.categoriesRead.limit,
    ttl: AUTH_RATE_LIMITS.categoriesRead.ttl,
  },
};

const WRITE_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.categoriesWrite.limit,
    ttl: AUTH_RATE_LIMITS.categoriesWrite.ttl,
  },
};

@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly categories: CategoriesService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @RateLimitScope('user')
  @Throttle(READ_THROTTLE)
  async list(
    @Req() request: Request,
    @Query({ schema: categoryListQuerySchema }) query: CategoryListQuery,
  ): Promise<PublicCategory[]> {
    return this.categories.list(
      await this.tokens.userIdFromRequest(request),
      query,
    );
  }

  @Post()
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async create(
    @Req() request: Request,
    @Body({ schema: categoryCreateSchema }) body: CategoryCreatePayload,
  ): Promise<PublicCategory> {
    return this.categories.create(
      await this.tokens.userIdFromRequest(request),
      body,
    );
  }

  @Get(':id')
  @RateLimitScope('user')
  @Throttle(READ_THROTTLE)
  async get(
    @Req() request: Request,
    @Param('id') id: string,
  ): Promise<PublicCategory> {
    return this.categories.get(
      await this.tokens.userIdFromRequest(request),
      id,
    );
  }

  @Patch(':id')
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body({ schema: categoryPatchSchema }) body: CategoryPatchPayload,
  ): Promise<PublicCategory> {
    return this.categories.update(
      await this.tokens.userIdFromRequest(request),
      id,
      body,
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async remove(
    @Req() request: Request,
    @Param('id') id: string,
  ): Promise<void> {
    await this.categories.remove(
      await this.tokens.userIdFromRequest(request),
      id,
    );
  }
}
