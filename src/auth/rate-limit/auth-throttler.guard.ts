import { type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerGuard,
  type ThrottlerLimitDetail,
  type ThrottlerModuleOptions,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { TokenService } from '../token.service.js';
import {
  RATE_LIMIT_SCOPE,
  type RateLimitScopeName,
} from './rate-limit-scope.decorator.js';

/**
 * The built-in guard, adjusted for the API contract:
 * - user-scoped counters are keyed by the bearer token's user id;
 * - `X-RateLimit-Reset` is a Unix timestamp in seconds, not seconds remaining;
 * - blocked responses carry all four rate-limit headers.
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly tokens: TokenService,
  ) {
    super(options, storageService, reflector);
  }

  protected async getTracker(
    req: Record<string, any>,
    context?: ExecutionContext,
  ): Promise<string> {
    const scope = context
      ? (this.reflector.getAllAndOverride<RateLimitScopeName>(
          RATE_LIMIT_SCOPE,
          [context.getHandler(), context.getClass()],
        ) ?? 'ip')
      : 'ip';

    if (scope === 'user') {
      const userId = await this.tokens.tryUserIdFromRequest(req as Request);

      if (userId) return `user:${userId}`;
    }

    return `ip:${getClientIp(req)}`;
  }

  protected setResponseHeader(
    res: Record<string, any>,
    name: string,
    value: string | number,
  ): void {
    if (name.startsWith(`${this.headerPrefix}-Reset`)) {
      super.setResponseHeader(
        res,
        name,
        Math.ceil(Date.now() / 1000 + Number(value)),
      );
      return;
    }

    super.setResponseHeader(res, name, value);
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    detail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { res } = this.getRequestResponse(context);

    this.setResponseHeader(res, `${this.headerPrefix}-Limit`, detail.limit);
    this.setResponseHeader(res, `${this.headerPrefix}-Remaining`, 0);
    this.setResponseHeader(
      res,
      `${this.headerPrefix}-Reset`,
      detail.ttl / 1000,
    );
    this.setResponseHeader(
      res,
      'Retry-After',
      Math.max(1, detail.timeToBlockExpire),
    );

    await super.throwThrottlingException(context, detail);
  }
}

function getClientIp(req: Record<string, any>): string {
  const forwardedFor = firstHeaderValue(req.headers?.['x-forwarded-for']);

  if (forwardedFor) {
    const firstAddress = forwardedFor.split(',')[0]?.trim();

    if (firstAddress) return firstAddress;
  }

  const realIp = firstHeaderValue(req.headers?.['x-real-ip'])?.trim();

  if (realIp) return realIp;

  return typeof req.ip === 'string' && req.ip ? req.ip : 'unknown';
}

function firstHeaderValue(value: unknown): string | undefined {
  if (Array.isArray(value)) {
    return typeof value[0] === 'string' ? value[0] : undefined;
  }

  return typeof value === 'string' ? value : undefined;
}
