import { type INestApplication, RequestMethod } from '@nestjs/common';

/**
 * Applies the HTTP configuration shared by `main.ts` and the e2e tests, so the
 * tests exercise the same routes (including the `/api` prefix) as production.
 */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api', {
    exclude: [{ path: '/', method: RequestMethod.GET }],
  });
}
