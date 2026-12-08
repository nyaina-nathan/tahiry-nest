import { hours, minutes } from '@nestjs/throttler';
import type { RateLimitScopeName } from './rate-limit-scope.decorator.js';

export type RateLimitPolicy = {
  limit: number;
  ttl: number;
  scope: RateLimitScopeName;
};

/** Mirrors the policies used by the existing Next.js API. */
export const AUTH_RATE_LIMITS = {
  register: { limit: 5, ttl: hours(1), scope: 'ip' },
  login: { limit: 10, ttl: minutes(15), scope: 'ip' },
  logout: { limit: 60, ttl: minutes(1), scope: 'ip' },
  passwordReset: { limit: 5, ttl: minutes(15), scope: 'ip' },
  passwordResetChange: { limit: 5, ttl: minutes(15), scope: 'ip' },
  passwordConfirm: { limit: 20, ttl: minutes(15), scope: 'ip' },
  emailChange: { limit: 5, ttl: hours(1), scope: 'user' },
  emailConfirm: { limit: 20, ttl: minutes(15), scope: 'ip' },
  meRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  meWrite: { limit: 60, ttl: minutes(1), scope: 'user' },
  categoriesRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  categoriesWrite: { limit: 60, ttl: minutes(1), scope: 'user' },
  accountsRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  accountsWrite: { limit: 60, ttl: minutes(1), scope: 'user' },
  movementsRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  movementsWrite: { limit: 60, ttl: minutes(1), scope: 'user' },
  transfer: { limit: 30, ttl: minutes(1), scope: 'user' },
  balanceRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  export: { limit: 10, ttl: hours(1), scope: 'user' },
  remindersRead: { limit: 120, ttl: minutes(1), scope: 'user' },
  remindersWrite: { limit: 60, ttl: minutes(1), scope: 'user' },
} as const satisfies Record<string, RateLimitPolicy>;
