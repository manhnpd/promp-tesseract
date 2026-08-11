# D.3: Dead code audit (2026-08-05)

## Scope
Find unused exports, dead shims, and unreferenced files that can
be removed in the Phase A 1f cleanup.

## Findings

### Shims with no direct callers (kept for 1f migration)

The following files re-export functions as no-ops so the 1f
consumer migration can move callers in batches without breaking
the build. Each is called by 15+ consumer files still on raw SQL:

| File | Re-export | Consumers |
|---|---|---|
| `src/lib/queries.ts` | `listPromptsPaginated`, `listDeletedPrompts`, `emptyTrash` | gallery/[id], dashboard, gallery |
| `src/lib/community-queries.ts` | `toggleLike`, `getLikeCount`, `userLikesSet`, `listTrending` | gallery/[id], likes route |
| `src/lib/taxonomy.ts` | 14 tag/folder/soft-delete fns | dashboard, prompts/manage, components |
| `src/lib/templates-analytics.ts` | `getPopularity`, `addFavorite`, `recordUse` | templates routes |
| `src/lib/subscriptions.ts` | 12 plan/quota/dunning fns | every AI/billing route |
| `src/lib/audit.ts` | `logAudit` | admin + cron handlers |
| `src/lib/api-keys.ts` | `createApiKey`, `validateApiKey` | /api/v1/keys |

### No-op schema bootstrappers (not dead, but worth tracking)

| Function | Caller count | Why it's still here |
|---|---|---|
| `ensureBillingSchema` | 15+ API routes + crons | Calls into Drizzle repos (no-op); awaited for backwards compat |
| `ensureTaxonomyTables` | 6+ components + routes | Same pattern |
| `ensureApiKeysTable` | 1 route | Same |
| `ensureAuditTable` | N routes | Same |
| `ensureSessionsTable` | N routes | Same |
| `ensureVnpaySchema` | 5 payment routes | Adds columns not in the Drizzle migration (multi-step) |

### Phase A pre-stubs that can be removed

- `src/lib/supabase/{client,server,queries}.ts` — removed in 1g ✅
- `supabase/schema.sql` — removed in 1g ✅

## Recommendation

**Do NOT remove the 1f shims yet.** They are actively used. The
proper cleanup is:
1. Finish 1f (migrate all 33 remaining consumer files)
2. Once each consumer imports directly from a repo, remove the
   shim's no-op function (callers stop calling it)
3. After all shim functions are unused, delete the shim file

This is tracked as a follow-up to 1f. Estimated: 1 commit per
shim removed, ~6 commits total.

## Files reviewed

- `src/lib/queries.ts` ✅ (in use)
- `src/lib/community-queries.ts` ✅ (in use)
- `src/lib/taxonomy.ts` ✅ (in use)
- `src/lib/templates-analytics.ts` ✅ (in use)
- `src/lib/subscriptions.ts` ✅ (in use)
- `src/lib/audit.ts` ✅ (in use)
- `src/lib/api-keys.ts` ✅ (in use)
- `src/lib/db.ts` ✅ (in use by ~30 consumer files pre-1f migration)
- `src/lib/supabase/` ✅ (removed in 1g)

---

## D.3 update — 2026-08-11 (1f batches 16–20)

Shims migrated to Drizzle and deleted. As of batch 20:

| Shim | Status | Last consumer removed in |
|---|---|---|
| `src/lib/queries.ts` | 🗑️ deleted | batch 18 (gallery pages swapped to repos/taxonomy + repos/queries) |
| `src/lib/community-queries.ts` | 🗑️ deleted | batch 16 (likes) + batch 20 (gallery pages) |
| `src/lib/taxonomy.ts` | �️ deleted | batch 18 (5 files) |
| `src/lib/audit.ts` | 🗑️ deleted | batch 17 (23 files) |
| `src/lib/templates-analytics.ts` | ⏳ retained | templates/[id], templates pages |
| `src/lib/subscriptions.ts` | ⏳ retained | 25+ AI/billing routes |
| `src/lib/api-keys.ts` | ⏳ retained | /api/v1/keys |

Batches 16–20 removed 4 of the 7 in-use shims (counted from D.3).
The remaining 3 are blocked on migrating their last consumers.

### No-op schema bootstrappers — updated counts

| Function | Status | Notes |
|---|---|---|
| `ensureBillingSchema` | still alive | many callers in subscriptions.ts |
| `ensureTaxonomyTables` | caller-free | Last call (manage/route.ts) removed in batch 18; function still exported from repos/taxonomy for safety |
| `ensureApiKeysTable` | still alive | /api/v1/keys |
| `ensureAuditTable` | still alive | cron/webhook-fail-rate and others |
| `ensureSessionsTable` | still alive | data.ts auth path |
| `ensureVnpaySchema` | caller-free | Removed in batch 19 from all 4 webhook routes |

### Open 1f cleanup

- Migrate `src/lib/templates-analytics.ts` consumers → delete shim
- Migrate `src/lib/subscriptions.ts` consumers → delete shim
- Migrate `src/lib/api-keys.ts` consumer → delete shim
- Migrate `src/lib/admin-queries.ts` (separate, raw SQL admin stats) — not a shim but a candidate for Drizzle port

### D.3 update — 2026-08-11 (1f batch 21)

Two more shims deleted:

| Shim | Status |
|---|---|
| `src/lib/api-keys.ts` | 🗑️ deleted |
| `src/lib/templates-analytics.ts` | 🗑️ deleted |

Last consumers migrated:
- src/app/api/v1/enhance/route.ts (validateApiKey)
- src/app/api/v1/keys/route.ts (createApiKey/listApiKeys/revokeApiKey)
- src/app/templates/page.tsx (getFavoritedByUser)

6 of 7 D.3-listed shims are now gone. Only `subscriptions.ts`
remains — it's the largest (25+ consumers across every AI/billing
route, with a substantial public API: plan lookup, token quota,
dunning, payments). Migration is multi-batch work.


### D.3 update — 2026-08-11 (1f batches 22–24)

**Phase A 1f migration complete.** The last shim
(`src/lib/subscriptions.ts`) was deleted in batch 24.

| Batch | Subscribers migrated |
|---|---|
| 22 | 10 plan/quota consumers (8 AI routes + auth/me + ai-gate) |
| 23 | 21 billing/cron/payment/team consumers + 12 `ensureBillingSchema()` no-op drops + 5 test mock re-targets |
| 24 | 10 page/lib/test consumers + shim deletion + 1 dynamic `await import` fix |

Final state:
- 7 of 7 D.3-listed shims deleted ✅
- All routes use Drizzle repos or raw Drizzle for cross-table joins
- No consumers import `@/lib/subscriptions` anymore

What's still on the legacy path:
- `src/lib/db.ts` — still in use by `data.ts` (auth), `repos/payment.ts`,
  some billing tables. Migration is out of scope for 1f.
- `src/lib/admin-queries.ts` — admin aggregate stats, raw SQL. Not a shim;
  candidate for a future Drizzle port.

Phase A 1f goal achieved: every D.3-listed re-export shim is gone.
