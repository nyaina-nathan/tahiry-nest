import { Controller, Get, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AUTH_RATE_LIMITS } from '../auth/rate-limit/rate-limit.policies.js';
import { RateLimitScope } from '../auth/rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from '../auth/token.service.js';
import { BalanceService } from './balance.service.js';
import type { Balance } from './balance.types.js';

@Controller('balance')
export class BalanceController {
  constructor(
    private readonly balance: BalanceService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @RateLimitScope('user')
  @Throttle({
    default: {
      limit: AUTH_RATE_LIMITS.balanceRead.limit,
      ttl: AUTH_RATE_LIMITS.balanceRead.ttl,
    },
  })
  async get(@Req() request: Request): Promise<Balance> {
    return this.balance.get(await this.tokens.userIdFromRequest(request));
  }
}
