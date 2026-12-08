import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const BEARER_PATTERN = /^Bearer\s+(.+)$/i;

export type SessionClaims = {
  sub: string;
};

@Injectable()
export class TokenService {
  constructor(private readonly jwt: JwtService) {}

  /** Issues the 7-day HS256 session JWT sent to clients as a bearer token. */
  issue(userId: string): Promise<string> {
    return this.jwt.signAsync({}, { subject: userId });
  }

  /** Resolves the authenticated user id, throwing 401 when the header is bad. */
  async userIdFromRequest(request: Request): Promise<string> {
    const token = this.extractToken(request);

    if (!token) {
      throw unauthorized();
    }

    try {
      const payload = await this.jwt.verifyAsync<SessionClaims>(token);

      if (!payload.sub || !UUID_PATTERN.test(payload.sub)) {
        throw unauthorized();
      }

      return payload.sub;
    } catch {
      throw unauthorized();
    }
  }

  /** Rate-limit helper: the user id when valid, `null` otherwise. */
  async tryUserIdFromRequest(request: Request): Promise<string | null> {
    try {
      return await this.userIdFromRequest(request);
    } catch {
      return null;
    }
  }

  private extractToken(request: Request): string | null {
    const header = request.headers.authorization;

    if (typeof header !== 'string') return null;

    const match = BEARER_PATTERN.exec(header);

    return match?.[1]?.trim() || null;
  }
}

function unauthorized(): UnauthorizedException {
  return new UnauthorizedException('Authentication is missing or invalid.');
}
