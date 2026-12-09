import { ConfigService } from '@nestjs/config';
import { resolveCorsOrigins } from './cors.js';

function createConfig(values: Record<string, string | undefined>): ConfigService {
  return new ConfigService(values);
}

describe('resolveCorsOrigins', () => {
  it('falls back to the local development origins outside production', () => {
    expect(resolveCorsOrigins(createConfig({}))).toEqual([
      'http://localhost:3000',
      'http://localhost:5173',
    ]);
  });

  it('requires CORS_ORIGINS in production', () => {
    expect(() =>
      resolveCorsOrigins(createConfig({ NODE_ENV: 'production' })),
    ).toThrow('CORS_ORIGINS must be configured in production.');
  });

  it('parses the comma-separated list and trims whitespace', () => {
    expect(
      resolveCorsOrigins(
        createConfig({
          CORS_ORIGINS:
            ' https://app.tahiry.com , http://localhost:8081 , ',
        }),
      ),
    ).toEqual(['https://app.tahiry.com', 'http://localhost:8081']);
  });

  it('normalizes origins to their bare origin', () => {
    expect(
      resolveCorsOrigins(
        createConfig({
          CORS_ORIGINS: 'https://app.tahiry.com/,https://api.tahiry.com/path',
        }),
      ),
    ).toEqual(['https://app.tahiry.com', 'https://api.tahiry.com']);
  });

  it('allows every origin when configured with a wildcard', () => {
    expect(
      resolveCorsOrigins(createConfig({ CORS_ORIGINS: '*' })),
    ).toEqual('*');
  });

  it('rejects a wildcard mixed with explicit origins', () => {
    expect(() =>
      resolveCorsOrigins(
        createConfig({ CORS_ORIGINS: '*,https://app.tahiry.com' }),
      ),
    ).toThrow('CORS_ORIGINS cannot combine "*" with other origins.');
  });

  it('rejects invalid origins', () => {
    expect(() =>
      resolveCorsOrigins(createConfig({ CORS_ORIGINS: 'not-a-url' })),
    ).toThrow('CORS_ORIGINS contains an invalid origin: "not-a-url".');
  });
});
