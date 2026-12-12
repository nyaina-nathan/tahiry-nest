****# AGENTS.md

## Project

NestJS 12 + TypeScript API for `tahiry` (personal finance). It serves every endpoint the web app uses: auth, accounts, categories, money movements, transfers, balance, exports and email reminders. `docs/api/api.yaml` is the API contract. `docs/db/V1__table_init.sql` owns the database schema. The weekly summary email is not here; it runs from the Next.js app on Vercel.

## Commands

Use npm; `package-lock.json` is the only lockfile.

- `npm install` - `postinstall` runs `prisma generate` into `src/generated/prisma` (gitignored).
- `cp .env.example .env`, then set `DATABASE_URL` and `JWT_SECRET`. `AppModule` fails during startup/testing if either is missing.
- `npm run start:dev` (watch), `npm run start`, or `npm run build` + `npm run start:prod` (PORT defaults to 3000).
- `npm test`, `npm run test:e2e`, `npm run test:cov`.
- One unit file: `npx vitest run src/auth/token.service.spec.ts`.
- One e2e file: `npx vitest run --config vitest.config.e2e.ts test/auth.e2e-spec.ts`.
- `npm run lint` is oxlint with type-aware rules; `npm run format` is Prettier over `src/` and `test/` only.
- `npm run build` is the typecheck; there is no standalone typecheck script.

Tests need no running PostgreSQL: unit tests mock Prisma, and auth e2e replaces repositories with `vi.fn()` stubs. They do need the two env vars above.

## Runtime layout

- `src/main.ts` creates the app; `src/app.setup.ts` holds HTTP setup shared with e2e. It sets the global `/api` prefix, excluding `GET /`, and enables CORS from `CORS_ORIGINS` (comma-separated; required in production, defaults to `http://localhost:3000` and `http://localhost:5173` otherwise).
- `AppModule` registers a global `ConfigModule`, `ThrottlerModule` (120/min default), `StandardSchemaValidationPipe`, `ApiExceptionFilter`, and `AuthThrottlerGuard`.
- Express is the HTTP platform; handlers use `Request`/`Response` from `express`.
- `PrismaModule` is global; inject `PrismaService` anywhere. Auth data access lives in `auth/users.repository.ts` and `auth/password-reset-tokens.repository.ts`, not in services/controllers.
- This is an ESM package: relative imports end in `.js`, and `__dirname` is unavailable (use `import.meta.dirname`).

## Auth behavior

- Stateless bearer JWTs (HS256, 7 days) are returned in the register/login body. No cookies, sessions, Passport, or server-side logout; `POST /api/auth/logout` is 204 and revokes nothing.
- There is no global auth guard. Protected handlers call `TokenService.userIdFromRequest(req)` themselves; `tryUserIdFromRequest` is only for rate-limit tracking. `@RateLimitScope('user')` changes the counter key, not authentication.
- Zod schemas in `auth.schemas.ts` are the only validation source: use `@Body({ schema })`, not class-validator DTOs.
- Confirmation endpoints redirect to `FRONTEND_URL` (the web app origin, required HTTPS in production), not to a relative path on the API host.
- Throw Nest `HttpException`s and let `ApiExceptionFilter` shape them to `docs/api/api.yaml`: `{ error: { code, message, details? } }`, a distinct 429 shape, and `WWW-Authenticate: Bearer` on 401. Do not hand-build error JSON.
- Select users through `publicUserSelect`; never expose `passwordHash`. `toPublicUser` maps `createdAt` to the API's `created_at`.
- Register creates the user and a default `cash` account in one transaction.
- Rate limits live in `AUTH_RATE_LIMITS`; add a policy there, mirror it with `@Throttle(...)`, and use `@RateLimitScope('user')` on user-keyed routes. The custom guard keys IPs on the first `X-Forwarded-For` and emits `X-RateLimit-Reset` as Unix seconds.
- Password reset and email change tokens are 32 random bytes in hex; only their SHA-256 hashes are stored. TTLs are 5 and 10 minutes. Confirmation endpoints 303-redirect to frontend paths (`/login`, `/password-change`, `/settings`), not JSON.
- Email delivery uses Resend through `EmailService` in `src/email/`. It needs `RESEND_API_KEY` and `EMAIL_FROM`; links are built from `APP_URL` (defaults to `http://localhost:3000` outside production, required HTTPS in production). Password reset and email change clean up their token/pending state if sending fails. Confirmation emails currently link to the API confirm routes, which redirect into the web app; the mobile adaptation is marked with `TODO(mobile)` in the auth controller and services.
- Email-dependent endpoints fail at request time when Resend is not configured; the rest of the API works without it.

## Database (Prisma 7)

- `docs/db/V1__table_init.sql` is the schema source of truth. Prisma does not run migrations and there is no migrations folder.
- `prisma/schema.prisma` is introspected from the live database. After changing SQL: apply it, run `npm run prisma:pull`, re-apply the renames (PascalCase models, camelCase fields, explicit relation names), then `npm run prisma:generate`. `npm run prisma:check` fails if schema and database have drifted.
- The generated client is local, not `@prisma/client`: import from `../generated/prisma/client.js` (adjust depth). It is gitignored and rebuilt by `postinstall`/`prisma:generate`.
- Prisma 7 uses the `@prisma/adapter-pg` driver adapter; `PrismaService` already wires it from `DATABASE_URL`. Don't instantiate `PrismaClient` directly.
- Check constraints (`categories.cat_type`, `weekly_reminder.day_of_week`) exist only in SQL. `WeeklyReminder.time` is a `DateTime` in Prisma because Prisma has no native `time` type; its date part is meaningless.

## Testing

- Unit files are `*.spec.ts` beside the code; e2e files are `test/*.e2e-spec.ts`. Vitest globals are enabled, so use `vi.fn()`, not `jest.fn()`.
- E2E must call `configureApp(app)` so routes match production (`/api/...`). `test/app.e2e-spec.ts` expects `GET /` to return `Hello World!`.
- Set `JWT_SECRET` and `DATABASE_URL` before importing `AppModule`; `test/auth.e2e-spec.ts` uses a dynamic import for this reason.
- Auth e2e overrides `UsersRepository` and `PasswordResetTokensRepository`; when adding a repository method used by a route, add it to the mock too.
- Throttle state persists within the test app. Give each request on an IP-keyed route a unique `X-Forwarded-For` (as auth e2e does) or later tests will hit 429.
- When a task specifies tests, follow it; otherwise add focused tests for changed behavior rather than broad e2e coverage.

## Docs and skills

- Nest 12 docs index: https://docs.nestjs.com/llms.txt. Check first-party `@nestjs/*` packages before adding a library.
- Agent skills are installed in `.agents/skills` (`nestjs`, `nestjs-auth`, `nestjs-data`, `nestjs-feature`, `nestjs-production`, `nestjs-testing`, plus Prisma skills). Load the matching skill; update Nest's with `npx @nestjs/skills add --agent agents`.
- NestJS Observe is not wired in. Add it only when the task calls for it: `npx @nestjs/observe link` writes `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET`. Once linked, investigate production incidents with Observe's data/MCP rather than guessing from code.
