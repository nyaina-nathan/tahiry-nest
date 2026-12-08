import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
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
  EmailReminderCreatePayload,
  EmailReminderPatchPayload,
} from './email-reminders.schemas.js';
import {
  emailReminderCreateSchema,
  emailReminderPatchSchema,
} from './email-reminders.schemas.js';
import { EmailRemindersService } from './email-reminders.service.js';
import type { PublicEmailReminder } from './email-reminders.types.js';

const READ_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.remindersRead.limit,
    ttl: AUTH_RATE_LIMITS.remindersRead.ttl,
  },
};

const WRITE_THROTTLE = {
  default: {
    limit: AUTH_RATE_LIMITS.remindersWrite.limit,
    ttl: AUTH_RATE_LIMITS.remindersWrite.ttl,
  },
};

@Controller('email-reminders')
export class EmailRemindersController {
  constructor(
    private readonly reminders: EmailRemindersService,
    private readonly tokens: TokenService,
  ) {}

  @Get()
  @RateLimitScope('user')
  @Throttle(READ_THROTTLE)
  async get(@Req() request: Request): Promise<PublicEmailReminder> {
    return this.reminders.get(await this.tokens.userIdFromRequest(request));
  }

  @Post()
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async create(
    @Req() request: Request,
    @Body({ schema: emailReminderCreateSchema })
    body: EmailReminderCreatePayload,
  ): Promise<PublicEmailReminder> {
    return this.reminders.create(
      await this.tokens.userIdFromRequest(request),
      body,
    );
  }

  @Patch()
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async update(
    @Req() request: Request,
    @Body({ schema: emailReminderPatchSchema })
    body: EmailReminderPatchPayload,
  ): Promise<PublicEmailReminder> {
    return this.reminders.update(
      await this.tokens.userIdFromRequest(request),
      body,
    );
  }

  @Delete()
  @HttpCode(204)
  @RateLimitScope('user')
  @Throttle(WRITE_THROTTLE)
  async remove(@Req() request: Request): Promise<void> {
    await this.reminders.remove(await this.tokens.userIdFromRequest(request));
  }
}
