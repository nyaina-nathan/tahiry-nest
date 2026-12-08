import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { ThrottlerException } from '@nestjs/throttler';
import type {
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';
import { AuthThrottlerGuard } from './auth-throttler.guard.js';
import type { TokenService } from '../token.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';

function createGuard() {
  const reflector = { getAllAndOverride: vi.fn() };
  const tokens = { tryUserIdFromRequest: vi.fn() };
  const guard = new AuthThrottlerGuard(
    { throttlers: [] } as unknown as ThrottlerModuleOptions,
    {} as unknown as ThrottlerStorage,
    reflector as unknown as Reflector,
    tokens as unknown as TokenService,
  );

  return { guard, reflector, tokens };
}

function createContext(): ExecutionContext {
  return {
    getHandler: () => () => undefined,
    getClass: () => class TestController {},
  } as unknown as ExecutionContext;
}

describe('AuthThrottlerGuard', () => {
  it('keys user-scoped routes by bearer user id', async () => {
    const { guard, reflector, tokens } = createGuard();
    reflector.getAllAndOverride.mockReturnValue('user');
    tokens.tryUserIdFromRequest.mockResolvedValue(USER_ID);

    await expect(
      (guard as any).getTracker(
        { headers: {} } as unknown as Request,
        createContext(),
      ),
    ).resolves.toBe(`user:${USER_ID}`);
  });

  it('falls back to the client IP when there is no valid token', async () => {
    const { guard, reflector, tokens } = createGuard();
    reflector.getAllAndOverride.mockReturnValue('user');
    tokens.tryUserIdFromRequest.mockResolvedValue(null);

    await expect(
      (guard as any).getTracker(
        {
          headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
          ip: '10.0.0.1',
        } as unknown as Request,
        createContext(),
      ),
    ).resolves.toBe('ip:203.0.113.7');
  });

  it('uses the IP for ip-scoped routes even with a token', async () => {
    const { guard, reflector, tokens } = createGuard();
    reflector.getAllAndOverride.mockReturnValue('ip');
    tokens.tryUserIdFromRequest.mockResolvedValue(USER_ID);

    await expect(
      (guard as any).getTracker(
        {
          headers: { 'x-real-ip': '198.51.100.9' },
          ip: '10.0.0.1',
        } as unknown as Request,
        createContext(),
      ),
    ).resolves.toBe('ip:198.51.100.9');
    expect(tokens.tryUserIdFromRequest).not.toHaveBeenCalled();
  });

  it('turns the throttler reset header into a Unix timestamp', () => {
    const { guard } = createGuard();
    const response = { setHeader: vi.fn() };

    (guard as any).setResponseHeader(response, 'X-RateLimit-Reset', 30);

    const value = response.setHeader.mock.calls[0][1] as number;
    expect(value).toBeGreaterThanOrEqual(Math.ceil(Date.now() / 1000 + 30) - 1);
  });

  it('sets every rate-limit header before throwing on a blocked request', async () => {
    const { guard } = createGuard();
    const response = { setHeader: vi.fn() };
    const context = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
        getResponse: () => response,
      }),
    } as unknown as ExecutionContext;

    await expect(
      (guard as any).throwThrottlingException(context, {
        totalHits: 6,
        timeToExpire: 60,
        isBlocked: true,
        timeToBlockExpire: 40,
        ttl: 60_000,
        limit: 5,
        key: 'key',
        tracker: 'ip:203.0.113.7',
      }),
    ).rejects.toBeInstanceOf(ThrottlerException);

    expect(response.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', 5);
    expect(response.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', 0);
    expect(response.setHeader).toHaveBeenCalledWith('Retry-After', 40);
    const resetCall = response.setHeader.mock.calls.find(
      ([name]) => name === 'X-RateLimit-Reset',
    );
    const reset = resetCall?.[1] as number;
    expect(reset).toBeGreaterThanOrEqual(Math.ceil(Date.now() / 1000 + 60) - 1);
  });
});
