import type { ConfigService } from '@nestjs/config';

const DEVELOPMENT_APP_URL = 'http://localhost:3000';

function isProduction(config: ConfigService): boolean {
  return config.get<string>('NODE_ENV') === 'production';
}

/**
 * The public origin used in emailed links. Defaults to the local web app
 * outside production, but production requires an explicit HTTPS origin so
 * links never point at localhost or plain HTTP.
 */
export function resolveAppUrl(config: ConfigService): string {
  const configuredUrl = config.get<string>('APP_URL');
  const appUrl =
    configuredUrl ?? (isProduction(config) ? undefined : DEVELOPMENT_APP_URL);

  if (!appUrl) {
    throw new Error('APP_URL must be configured in production.');
  }

  const url = new URL(appUrl);

  if (isProduction(config) && url.protocol !== 'https:') {
    throw new Error('APP_URL must use HTTPS in production.');
  }

  return url.origin;
}
