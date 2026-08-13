import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/lib/drizzle/schema.pg.ts',
  out: './drizzle/migrations.pg',
  dbCredentials: {
    url: process.env.POSTGRES_URL ?? 'postgres://postgres:test@localhost:5432/postgres',
  },
  verbose: true,
  strict: true,
});
