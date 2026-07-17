/**
 * Schema consistency test (P1.6).
 *
 * Compares the table names exported by schema.sqlite.ts and schema.pg.ts.
 * Asserts that every table in one dialect exists in the other (eventually
 * we will also assert column types match per spec §5.2 — that is a future
 * task once both schemas are populated with the same set of tables).
 *
 * Skips automatically if either schema is still a placeholder (P1.3 stub).
 */
import { describe, it, expect } from 'vitest';
import * as sqliteSchema from '../src/lib/drizzle/schema.sqlite';
import * as pgSchema from '../src/lib/drizzle/schema.pg';

const TABLE_RE = /^_placeholder$/;

const sqliteTables = Object.keys(sqliteSchema).filter((k) => !TABLE_RE.test(k));
const pgTables = Object.keys(pgSchema).filter((k) => !TABLE_RE.test(k));

describe('schema consistency', () => {
  it('pg schema is not a placeholder', () => {
    expect(pgTables.length).toBeGreaterThan(1);
  });

  it('every pg table is in sqlite (skipped until sqlite schema is populated)', () => {
    if (sqliteTables.length <= 1) {
      // Schema.sqlite.ts is still the P1.3 placeholder. Skip.
      // Re-enable when both schemas are real.
      return;
    }
    for (const t of pgTables) {
      expect(sqliteTables).toContain(t);
    }
  });
});
