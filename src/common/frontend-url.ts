import type { ConfigService } from '@nestjs/config';

const DEVELOPMENT_FRONTEND_URL = 'http://localhost:3000';

/**
 * The web app origin that confirmation redirects land on. Defaults to the
 * local web app outside production; production requires an explicit HTTPS
 * origin so redirects never point at localhost or plain HTTP.
 */
export function resolveFrontendUrl(config: ConfigService): string {
  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const configuredUrl = config.get<string>('FRONTEND_URL');
  const frontendUrl =
    configuredUrl ?? (isProduction ? undefined : DEVELOPMENT_FRONTEND_URL);

  if (!frontendUrl) {
    throw new Error('FRONTEND_URL must be configured in production.');
  }

  const url = new URL(frontendUrl);

  if (isProduction && url.protocol !== 'https:') {
    throw new Error('FRONTEND_URL must use HTTPS in production.');
  }

  return url.origin;
}
