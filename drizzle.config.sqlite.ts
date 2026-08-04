import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'sqlite',
  schema: './src/lib/drizzle/schema.sqlite.ts',
  out: './drizzle/migrations.sqlite',
  dbCredentials: {
    url: process.env.SQLITE_PATH ?? './data/dev.db',
  },
  verbose: true,
  strict: true,
});
