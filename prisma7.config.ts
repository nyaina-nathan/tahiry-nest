// Config for the Prisma CLI (Prisma ORM 7.x).
//
// The schema is introspected from the database described by DATABASE_URL; the
// SQL files in docs/db/ own the migrations, so there is no migrations folder.
// `process.env` is used instead of the `env()` helper so commands that do not
// touch the database (e.g. `prisma generate` in a postinstall hook) still work
// when DATABASE_URL is not set.
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env['DATABASE_URL'] ?? '',
  },
});
