import type { Config } from 'drizzle-kit';

export default {
  schema: './src/db/schema.ts',
  driver: 'better-sqlite3',
  dbCredentials: { url: './dev.sqlite' },
  migrations: {
    table: '__drizzle_migrations',
    schema: 'public',
  },
} satisfies Config;
