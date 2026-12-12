import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { resolveFrontendUrl } from './frontend-url.js';

describe('resolveFrontendUrl', () => {
  it('defaults to the local web app outside production', () => {
    expect(resolveFrontendUrl(new ConfigService({}))).toBe(
      'http://localhost:3000',
    );
  });

  it('returns the configured origin without a trailing path', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      FRONTEND_URL: 'https://www.tahiry.xyz/',
    });

    expect(resolveFrontendUrl(config)).toBe('https://www.tahiry.xyz');
  });

  it('requires FRONTEND_URL in production', () => {
    const config = new ConfigService({ NODE_ENV: 'production' });

    expect(() => resolveFrontendUrl(config)).toThrow(
      'FRONTEND_URL must be configured in production.',
    );
  });

  it('requires HTTPS in production', () => {
    const config = new ConfigService({
      NODE_ENV: 'production',
      FRONTEND_URL: 'http://www.tahiry.xyz',
    });

    expect(() => resolveFrontendUrl(config)).toThrow(
      'FRONTEND_URL must use HTTPS in production.',
    );
  });
});
