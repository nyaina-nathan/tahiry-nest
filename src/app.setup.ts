import { type INestApplication, RequestMethod } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { resolveCorsOrigins } from './common/cors.js';

/**
 * Applies the HTTP configuration shared by `main.ts` and the e2e tests, so the
 * tests exercise the same routes (including the `/api` prefix) as production.
 */
export function configureApp(app: INestApplication): void {
  app.enableCors({
    origin: resolveCorsOrigins(app.get(ConfigService)),
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.setGlobalPrefix('api', {
    exclude: [{ path: '/', method: RequestMethod.GET }],
  });
}
