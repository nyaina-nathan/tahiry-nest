import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { TokenService } from './token.service.js';

const USER_ID = '3f2b4c1d-9e8a-4b7c-8d6e-5f4a3b2c1d0e';
const SECRET = 'test-secret-with-enough-entropy';

function requestWith(header?: string): Request {
  return {
    headers: header ? { authorization: header } : {},
  } as Request;
}

describe('TokenService', () => {
  let jwt: JwtService;
  let service: TokenService;

  beforeEach(() => {
    jwt = new JwtService({
      secret: SECRET,
      signOptions: { expiresIn: '7d', algorithm: 'HS256' },
    });
    service = new TokenService(jwt);
  });

  it('issues a token that resolves back to the user id', async () => {
    const token = await service.issue(USER_ID);

    await expect(
      service.userIdFromRequest(requestWith(`Bearer ${token}`)),
    ).resolves.toBe(USER_ID);
  });

  it('accepts a case-insensitive bearer scheme', async () => {
    const token = await service.issue(USER_ID);

    await expect(
      service.userIdFromRequest(requestWith(`bearer ${token}`)),
    ).resolves.toBe(USER_ID);
  });

  it('rejects a missing authorization header', async () => {
    await expect(
      service.userIdFromRequest(requestWith()),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a non-bearer authorization header', async () => {
    await expect(
      service.userIdFromRequest(requestWith(`Basic ${USER_ID}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token signed with another secret', async () => {
    const otherJwt = new JwtService({ secret: 'another-secret' });
    const token = await otherJwt.signAsync({}, { subject: USER_ID });

    await expect(
      service.userIdFromRequest(requestWith(`Bearer ${token}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const token = await jwt.signAsync(
      {},
      { subject: USER_ID, expiresIn: '-1s' },
    );

    await expect(
      service.userIdFromRequest(requestWith(`Bearer ${token}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token whose subject is not a UUID', async () => {
    const token = await jwt.signAsync({}, { subject: 'not-a-uuid' });

    await expect(
      service.userIdFromRequest(requestWith(`Bearer ${token}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('returns null from tryUserIdFromRequest for invalid credentials', async () => {
    await expect(
      service.tryUserIdFromRequest(requestWith('Bearer nope')),
    ).resolves.toBeNull();
  });
});
