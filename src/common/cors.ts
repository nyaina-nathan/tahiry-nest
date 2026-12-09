import type { ConfigService } from '@nestjs/config';

/** Browser origins allowed to call the API during local development. */
const DEVELOPMENT_ORIGINS = [
  'http://localhost:3000',
  'http://localhost:5173',
];

function normalizeOrigin(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    throw new Error(`CORS_ORIGINS contains an invalid origin: "${value}".`);
  }
}

/**
 * Browser origins allowed to call the API, read from the comma-separated
 * `CORS_ORIGINS` variable. Outside production it defaults to the local web
 * origins; production requires an explicit list or `*` so a deployment never
 * silently accepts every origin.
 */
export function resolveCorsOrigins(config: ConfigService): string | string[] {
  const configured = config.get<string>('CORS_ORIGINS')?.trim();

  if (!configured) {
    if (config.get<string>('NODE_ENV') === 'production') {
      throw new Error('CORS_ORIGINS must be configured in production.');
    }

    return DEVELOPMENT_ORIGINS;
  }

  const origins = configured
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  if (origins.includes('*')) {
    if (origins.length > 1) {
      throw new Error('CORS_ORIGINS cannot combine "*" with other origins.');
    }

    return '*';
  }

  return origins.map(normalizeOrigin);
}
