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
  MovementCreatePayload,
  MovementListQuery,
  MovementPatchPayload,
} from './money-movements.schemas.js';
import {
  movementCreateSchema,
  movementListQuerySchema,
  movementPatchSchema,
} from './money-movements.schemas.js';
import { MoneyMovementsService } from './money-movements.service.js';
import type { MovementPage, PublicMovement } from './money-movements.types.js';

const READ_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.movementsRead.limit,
    ttl: AUTH_RATE_LIMITS.movementsRead.ttl,
  },
};

const WRITE_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.movementsWrite.limit,
    ttl: AUTH_RATE_LIMITS.movementsWrite.ttl,
  },
};

@Controller('money-movements')
export class MoneyMovementsController {
  constructor(
    private readonly movements: MoneyMovementsService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @RateLimitScope('user')
  @Throttle(READ_THROTTLE)
  async list(
    @Req() request: Request,
    @Query({ schema: movementListQuerySchema }) query: MovementListQuery,
  ): Promise<MovementPage> {
    return this.movements.list(
      await this.tokens.userIdFromRequest(request),
      query,
    );
  }

  @Post()
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async create(
    @Req() request: Request,
    @Body({ schema: movementCreateSchema }) body: MovementCreatePayload,
  ): Promise<PublicMovement> {
    return this.movements.create(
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
  ): Promise<PublicMovement> {
    return this.movements.get(await this.tokens.userIdFromRequest(request), id);
  }

  @Patch(':id')
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body({ schema: movementPatchSchema }) body: MovementPatchPayload,
  ): Promise<PublicMovement> {
    return this.movements.update(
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
    await this.movements.remove(
      await this.tokens.userIdFromRequest(request),
      id,
    );
  }
}
