# Tahiry API

REST API for **tahiry**, a personal finance app. Built with [NestJS](https://nestjs.com) 12 and TypeScript on top of PostgreSQL, it handles authentication, accounts, categories, money movements, transfers, balances, exports and email reminders.

The API contract lives in [`docs/api/api.yaml`](docs/api/api.yaml), and the database schema in [`docs/db/V1__table_init.sql`](docs/db/V1__table_init.sql).

## Features

- **Auth:** registration, login, password reset and email change through Resend, and bearer-token sessions (JWT, 7 days).
- **Accounts and categories:** every user gets a default `cash` account on registration.
- **Money movements:** income and expenses, with listing, editing and deletion.
- **Transfers:** moving money between accounts.
- **Balance:** current balance across accounts.
- **Exports:** spreadsheet exports generated with ExcelJS.
- **Email reminders:** weekly reminder schedule per user.

## Tech stack

- NestJS 12 on Express
- TypeScript (ESM)
- PostgreSQL with Prisma 7 and the `@prisma/adapter-pg` driver adapter
- Zod for request validation
- Resend for transactional email
- Vitest for unit and end-to-end tests

## Getting started

Requirements: Node.js 24, npm and a PostgreSQL database.

```bash
$ npm install
$ cp .env.example .env   # then set DATABASE_URL and JWT_SECRET
$ npm run start:dev
```

`npm install` runs `prisma generate` into `src/generated/prisma`, which is gitignored.

```bash
# development, with watch mode
$ npm run start:dev

# development, one-off
$ npm run start

# production build
$ npm run build
$ npm run start:prod
```

The server listens on `PORT` (default `3000`). All routes are served under `/api`.

> [!WARNING]
> The app fails at startup if `DATABASE_URL` or `JWT_SECRET` is missing. Use a long random value (32+ bytes) for `JWT_SECRET`.

## Configuration

Variables are read from `.env` in development. Use the `.env.example` file as a starting point.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string. |
| `JWT_SECRET` | Yes | Signing key for bearer tokens. |
| `PORT` | No | HTTP port. Defaults to `3000`. |
| `CORS_ORIGINS` | In production | Comma-separated browser origins. Defaults to `http://localhost:3000` and `http://localhost:5173` outside production. |
| `FRONTEND_URL` | In production | Web app origin that email confirmation endpoints redirect to. Must use HTTPS in production. |
| `APP_URL` | In production | Public origin used in links inside emails. Must use HTTPS in production. |
| `RESEND_API_KEY` | For email | Resend API key. |
| `EMAIL_FROM` | For email | Sender address, for example `Tahiry <no-reply@example.com>`. |

> [!NOTE]
> The rest of the API works without Resend configured. Endpoints that send email (password reset and email change) fail at request time instead.

## API

All routes are prefixed with `/api`. Protected routes expect an `Authorization: Bearer <token>` header. Errors use the shape `{ "error": { "code", "message", "details?" } }`, as defined in `docs/api/api.yaml`.

| Area | Method and path | Purpose |
| --- | --- | --- |
| Auth | `POST /auth/register` | Create a user and a default `cash` account. |
| Auth | `POST /auth/login` | Return a bearer token. |
| Auth | `POST /auth/logout` | Returns `204`. Tokens are stateless, so nothing is revoked. |
| Auth | `GET /auth/me`, `PATCH /auth/me` | Read or update the current user. |
| Auth | `POST /auth/password-reset` | Email a password reset link. |
| Auth | `POST /auth/password-reset/change` | Set a new password with a reset token. |
| Auth | `GET /auth/password-change/confirm` | Confirmation link, redirects to the web app. |
| Auth | `POST /auth/email-change` | Request an email change. |
| Auth | `GET /auth/email-change/confirm` | Confirmation link, redirects to the web app. |
| Accounts | `GET, POST /accounts` | List or create accounts. |
| Accounts | `GET, PATCH, DELETE /accounts/:id` | Read, update or delete an account. |
| Categories | `GET, POST /categories` | List or create categories. |
| Categories | `GET, PATCH, DELETE /categories/:id` | Read, update or delete a category. |
| Money movements | `GET, POST /money-movements` | List or record money movements. |
| Money movements | `GET, PATCH, DELETE /money-movements/:id` | Read, update or delete a movement. |
| Transfers | `POST /transfer` | Move money between accounts. |
| Balance | `GET /balance` | Current balance. |
| Exports | `POST /exports` | Generate an export. |
| Email reminders | `GET, POST, PATCH, DELETE /email-reminders` | Manage the weekly reminder. |

`GET /` is outside the `/api` prefix and returns `Hello World!`.

> [!TIP]
> Confirmation endpoints redirect to pages in the web app rather than returning JSON. Use them from a browser, not from an API client.

## Database

The SQL files in `docs/db/` are the source of truth for the schema. Prisma is introspected from the live database and does not run migrations.

```bash
# create .env with DATABASE_URL first
$ npm run prisma:generate   # regenerate the client after a schema change

# after changing the SQL, re-introspect and re-apply the renames
# (PascalCase models, camelCase fields, explicit relation names)
$ npm run prisma:pull

# fail when prisma/schema.prisma and the database have drifted apart
$ npm run prisma:check

# browse the database
$ npm run prisma:studio
```

`PrismaService` (`src/prisma/prisma.service.ts`) is exported from a global `PrismaModule`, so it can be injected anywhere. Import the generated client from `src/generated/prisma/client.js`, not from `@prisma/client`.

## Testing

```bash
# unit tests (Prisma is mocked)
$ npm run test

# end-to-end tests (repositories are stubbed)
$ npm run test:e2e

# coverage
$ npm run test:cov
```

No running PostgreSQL is needed for either suite. Both need `DATABASE_URL` and `JWT_SECRET` to be set.

Run a single file with `npx vitest run src/auth/token.service.spec.ts`, or `npx vitest run --config vitest.config.e2e.ts test/auth.e2e-spec.ts` for e2e.

## Linting and formatting

```bash
$ npm run lint     # oxlint with type-aware rules
$ npm run format   # Prettier over src/ and test/
```

`npm run build` is also the typecheck, since there is no separate typecheck script.

## Docker

The multi-stage `Dockerfile` builds the app on `node:24-slim`, installs production dependencies only, and runs as the `node` user on port `3000`.

```bash
$ docker build -t tahiry-api .
$ docker run --env-file .env -p 3000:3000 tahiry-api
```

> [!IMPORTANT]
> In production, set `CORS_ORIGINS`, `FRONTEND_URL` and `APP_URL`. The last two must use HTTPS.

## Related projects

- [tahiry-next](https://github.com/nyaina-nathan/tahiry): the Next.js web app (package name `tahiry`). It also runs the weekly summary email on Vercel, which is not part of this API.
- [tahiry-expo](https://github.com/nyaina-nathan/tahiry-expo): the Expo mobile app.
