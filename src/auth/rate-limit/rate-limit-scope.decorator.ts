import { SetMetadata } from '@nestjs/common';

export const RATE_LIMIT_SCOPE = 'rate_limit_scope';

export type RateLimitScopeName = 'ip' | 'user';

/** Marks a route whose rate-limit counter is keyed by user instead of IP. */
export const RateLimitScope = (scope: RateLimitScopeName) =>
  SetMetadata(RATE_LIMIT_SCOPE, scope);
