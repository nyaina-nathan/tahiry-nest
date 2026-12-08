import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { AUTH_RATE_LIMITS } from '../auth/rate-limit/rate-limit.policies.js';
import { RateLimitScope } from '../auth/rate-limit/rate-limit-scope.decorator.js';
import { TokenService } from '../auth/token.service.js';
import type {
  AccountCreatePayload,
  AccountPatchPayload,
} from './accounts.schemas.js';
import { accountCreateSchema, accountPatchSchema } from './accounts.schemas.js';
import { AccountsService } from './accounts.service.js';
import type { PublicAccount } from './accounts.types.js';

const READ_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.accountsRead.limit,
    ttl: AUTH_RATE_LIMITS.accountsRead.ttl,
  },
};

const WRITE_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.accountsWrite.limit,
    ttl: AUTH_RATE_LIMITS.accountsWrite.ttl,
  },
};

@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @RateLimitScope('user')
  @Throttle(READ_THROTTLE)
  async list(@Req() request: Request): Promise<PublicAccount[]> {
    return this.accounts.list(await this.tokens.userIdFromRequest(request));
  }

  @Post()
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async create(
    @Req() request: Request,
    @Body({ schema: accountCreateSchema }) body: AccountCreatePayload,
  ): Promise<PublicAccount> {
    return this.accounts.create(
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
  ): Promise<PublicAccount> {
    return this.accounts.get(await this.tokens.userIdFromRequest(request), id);
  }

  @Patch(':id')
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async update(
    @Req() request: Request,
    @Param('id') id: string,
    @Body({ schema: accountPatchSchema }) body: AccountPatchPayload,
  ): Promise<PublicAccount> {
    return this.accounts.update(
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
    await this.accounts.remove(
      await this.tokens.userIdFromRequest(request),
      id,
    );
  }
}
