/**
 * Shared schema types.
 *
 * Spec §5.1: types must be identical between schema.sqlite.ts and
 * schema.pg.ts. Today only the PG schema is populated; this file
 * re-exports the PG types. Once schema.sqlite.ts is real, add a
 * compile-time assertion that both produce identical shapes.
 */
export type { users, prompts, /* ...etc */ } from './schema.pg';
export type User = typeof import('./schema.pg').users.$inferSelect;
export type NewUser = typeof import('./schema.pg').users.$inferInsert;
