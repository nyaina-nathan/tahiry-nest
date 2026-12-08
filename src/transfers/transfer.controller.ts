import { Body, Controller, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AUTH_RATE_LIMITS } from '../auth/rate-limit/rate-limit.policies.js';
import { RateLimitScope } from '../auth/rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from '../auth/token.service.js';
import type { PublicMovement } from '../money-movements/money-movements.types.js';
import { transferSchema, type TransferPayload } from './transfer.schemas.js';
import { TransfersService } from './transfers.service.js';

@Controller('transfer')
export class TransferController {
  constructor(
    private readonly transfers: TransfersService,
    private readonly tokens: TokenService,
  ) {}

  @Post()
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.transfer.limit,
      ttl: AUTH_RATE_LIMITS.transfer.ttl,
    },
  })
  async create(
    @Req() request: Request,
    @Body({ schema: transferSchema }) body: TransferPayload,
  ): Promise<PublicMovement> {
    return this.transfers.create(
      await this.tokens.userIdFromRequest(request),
      body,
    );
  }
}
