# Templates Optimization — Design Spec

**Date:** 2026-07-16
**Status:** Draft (awaiting user approval)
**Scope:** `/templates` listing + `/templates/[id]` detail + supporting components

---

## Goal

Make the templates feature on PrompTesseract production-ready: better
discoverability, proper data model, and cleaner code that we can
maintain. The current state has 105 templates (51 base + 54 sub-
categorized new ones) but the surrounding UX has accumulated rough
edges — the detail modal is a 931-LOC monolith, the list view
mixes filter and display concerns, and the data model lacks
metadata for analytics / versioning.

This spec covers **stages A through G** of the optimization plan
(cleanup, refactor, metadata, analytics, related + collections,
admin tooling, discoverability).

---

## Out of scope

- Visual redesign of the detail modal (the user has been iterating
  on this recently and we have a working holographic design)
- Stripe / payment changes
- Any DB migrations that affect existing template data (we add
  fields, don't drop or rename)
- New templates content (focus is on the surrounding system)
- Multi-language template content (we add a `language` field but
  don't translate existing templates)
- A/B testing of prompts (idea 10 is v2 future)

---

## Data model changes

### `Template` interface (extends existing)

Add 6 new fields. None are required for the existing 51 templates —
they default to safe values on read.

```ts
export interface Template {
  // ...existing fields...

  /** 1 = beginner, 5 = advanced. Used to render a star meter on
   *  detail page and to filter the list. */
  difficulty: 1 | 2 | 3 | 4 | 5;

  /** 'vi' | 'en' | 'both'. Used for a small flag chip on detail. */
  language: 'vi' | 'en' | 'both';

  /** Rough output size hint. Shown in the existing token-count row. */
  estimatedTokens: number;

  /** Pre-computed 0–100 score. Refreshed by the analytics job. */
  popularity: number;

  /** Other templates to suggest on the detail page (up to 4). */
  relatedTemplateIds?: string[];

  /** ISO date the template was last edited. */
  lastUpdated: string;
}
```

### `TemplateCollection` (new)

```ts
export interface TemplateCollection {
  id: string;
  name: string;
  blurb: string;
  icon: string;            // lucide icon name
  templateIds: string[];
  /** ISO date */
  createdAt: string;
}
```

### `template_uses` table (new, in `src/lib/db.ts`)

```sql
CREATE TABLE IF NOT EXISTS template_uses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  template_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('view', 'use', 'copy')),
  created_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_template_uses_template_id
  ON template_uses(template_id, created_at DESC);
```

### `favorites` table (new)

```sql
CREATE TABLE IF NOT EXISTS template_favorites (
  user_id INTEGER NOT NULL,
  template_id TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, template_id)
);
```

The "recently used" feature in `localStorage` from PR #35 stays
(it's per-device and works without login). `favorites` is
server-side and works across devices.

### Backfill

A small script in `scripts/templates-backfill.ts` (or inline in
`src/lib/db.ts`) populates the new fields for the existing 105
templates:

- `difficulty`: 2 (beginner intermediate — most current templates
  are mid-level)
- `language`: `'vi'` for ~60% (current bias), `'both'` for the rest
- `estimatedTokens`: derived from `prompt.length / 4` at write time
- `popularity`: 50 (neutral baseline; analytics job recomputes)
- `relatedTemplateIds`: empty array (filled in by hand for the
  new ones; we'll add manual pairings for the existing 51 in a
  one-off)
- `lastUpdated`: today's date (2026-07-16)

We accept a one-time "all popularity = 50" baseline. Real numbers
populate once the analytics job runs.

---

## Component changes

### Stage A — Cleanup (low risk)

1. `TemplatesBrowser.tsx`:
   - Remove the `setCat` setter (kept `cat` for read-only URL
     filter, but it was unused in the filter memo after the
     sub-category branch). Switch to a pure function:
     `filtered = useMemo(() => filterTemplates(...), [...deps])`
   - Move `SUB_ICONS` map from inside the component to module scope
2. `lib/templates-helpers.ts` (new):
   - `normalizeTag(t)` — lowercase, strip non-alphanumeric,
     dedup against canonical list
   - `canonicalTagSet()` — exported set of all tags we want to
     preserve exact-case (`'B2B'`, `'SaaS'`, etc.)
3. `data/templates.ts`: backfill all 105 entries with the new
   fields (script).

### Stage B — Extract `TemplateDetailModal`

The 931-LOC monolith breaks into 6 files under
`src/components/templates/detail/`:

- `index.tsx` (orchestrator, ~50 LOC)
- `TemplateHeader.tsx` (~80 LOC) — back button, status badges,
  big title, blurb, primary action bar
- `TemplatePrompt.tsx` (~200 LOC) — typewriter + line numbers +
  inline sub-components
- `TemplateChangelog.tsx` (~180 LOC) — category banner, tips,
  per-category changelog
- `TemplateRelated.tsx` (~100 LOC) — similar templates grid
  (initially empty until relatedTemplateIds are populated)
- `TemplateCTASidebar.tsx` (~250 LOC) — sidebar + PrimaryButton
  + all PRO/anon/free states
- `useTypewriter.ts` (~30 LOC) — extracted custom hook
- `useHologramTilt.ts` (~40 LOC) — extracted custom hook for
  the mouse-following 3D tilt (re-enable in this stage; the
  3D tilt is currently disabled per a previous cleanup but
  the design ethos favors the holographic effect)

Plus 2 new helpers in `src/components/templates/detail/`:
- `CopyButton.tsx` (~50 LOC) — small reusable client component
  with success animation (reused in 3-4 places)
- `StatusBadge.tsx` (~30 LOC) — small reusable that renders
  isPro / authState / language as color-coded chips

### Stage C — Template Metadata v2

1. Update `Template` interface (see Data model changes)
2. `data/templates.ts` — backfill all 105 entries via script
3. New server helper `src/lib/templates-meta.ts`:
   - `getDifficultyStars(n)` → JSX (1-5 stars)
   - `getLanguageFlag(lang)` → "🇻🇳" / "🇬🇧" / "🇻🇳🇬🇧" or
     simple monospace
   - `computePopularity()` — run nightly via cron (see below)
4. `TemplateDetailModal` (or its extracted sub-components):
   - Show language flag near title
   - Show difficulty stars in the right sidebar
   - Show "Updated 2026-07-16" line at bottom
5. Filter UI on `/templates`:
   - `industries` chips (B2B, SaaS, E-commerce, Healthcare, etc.)
   - difficulty range slider (1-5)
   - "sort by" dropdown extended with `popular` option

### Stage D — Usage Analytics

1. DB schema (`src/lib/db.ts`) — add `template_uses` table
2. `src/lib/templates-analytics.ts`:
   - `trackUse(templateId, action, userId?)` — fire-and-forget
     POST to `/api/templates/[id]/track`
   - `getPopularity(templateId, since?)` — returns 0-100 score
   - `getRecent(limit)` — returns recent template IDs
   - `getByCategoryStats()` — counts per category
3. API route `src/app/api/templates/[id]/track/route.ts`:
   - POST, accepts `{ action: 'view' | 'use' | 'copy' }`
   - Reads `dataGetUser()` for user_id
   - Inserts row, returns `{ ok: true }`
4. Background fetch in client components:
   - `TemplateDetailModal` POSTs `view` on mount
   - `addRecentlyUsed` in `recently-used.ts` already calls; extend
     to also POST `use` to the API
   - `CopyButton` POSTs `copy` on successful copy
5. Server-side cron (or on-write update):
   - `getPopularity(id)` recomputes from a SQL window:
     - count of uses in last 7 days
     - count of views in last 30 days
     - 0-100 score: `min(100, 7d-uses * 10 + 30d-views * 2)`
   - Run on each `/templates/[id]/track` write
6. `popularity` field on `Template` is updated in-memory on the
   request, persisted in the data file by the nightly sync
   (or written back on first use)

### Stage E — Related Templates + Collections

1. `data/templates-collections.ts` (new) — 5–8 seed collections:
   - "Email Marketing Starter" (email-marketing × 3)
   - "B2B Sales Pack" (cold-outreach × 2 + closing × 1)
   - "PM Onboarding Kit" (documentation × 1 + user-research × 1
     + market-analysis × 1)
   - "Content Quickstart" (blog-articles × 2 + newsletters × 1)
   - "Engineering Standup" (code-review × 1 + incidents × 1
     + documentation × 1)
2. `data/related-templates.ts` (new) — manual `relatedTemplateIds`
   for top 20 templates (the rest fall back to "same sub-category"
   by default)
3. `TemplateRelated.tsx` (new component in stage B) — renders
   4 similar templates in a compact grid
4. `lib/templates-similar.ts` (new):
   - `getSimilar(templateId, limit=4)`:
     - First check explicit `relatedTemplateIds` from data
     - Fall back to: same sub-category, sorted by `popularity`
5. `/templates/collections/[id]/page.tsx` (new) — list templates
   in a collection with their blurb

### Stage F — Admin Tooling

1. `src/app/admin/templates/page.tsx` (new) — gated by
   `role: 'admin'` (re-use existing `dataGetUser()` guard)
2. Table view:
   - Columns: ID, title, category, sub-category, language,
     popularity, last updated
   - Sortable headers (server-rendered URL params)
   - Filter by category, sub, language, popularity range
3. Inline edit form:
   - Click row → expand to form below
   - Title, blurb, prompt, tags, industries, language,
     difficulty, status, lastUpdated, relatedTemplateIds
   - "Diff vs current" preview (read current, compute diff
     line-by-line)
   - "Save" → writes back to `data/templates.ts` AND updates
     `template_versions` (changelog)
4. Sub-route: `/admin/templates/[id]` (edit detail) for
   dedicated edit page (heavy edits)
5. New API: `POST /api/admin/templates/[id]` — writes to file
   + version
6. v1 read-only mode: even without write permission, admin
   can see popularity / versions

### Stage G — Discoverability Boosters

1. **"Popular this week"** carousel — top of `/templates`:
   - Show 5 templates sorted by `popularity` desc
   - Horizontal scroll on mobile, 5-up on desktop
2. **"New this month"** section — top 5 by `lastUpdated` desc
3. **"Favorites"** — localStorage + server-side via
   `/api/templates/[id]/favorite`:
   - POST → add
   - DELETE → remove
   - GET → list
   - "Favorites" filter on `/templates`
4. **Search autocomplete** — top 8 matches shown as dropdown
   - Debounced 100ms
   - Click suggestion → navigate
5. **Industry filter** chips: B2B / B2C / SaaS / E-commerce /
   Healthcare / Fintech / Education
6. **Breadcrumbs** on `/templates/[id]`:
   - `Templates / Marketing / Email Marketing`
   - All clickable
7. **"View all in Marketing →"** link at top of sub-detail

---

## API endpoints (all new)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/templates/[id]/track` | `{action}` | `{ok: true}` |
| POST | `/api/templates/[id]/favorite` | `{}` | `{ok: true, favorited: true}` |
| DELETE | `/api/templates/[id]/favorite` | `{}` | `{ok: true, favorited: false}` |
| GET | `/api/templates/[id]/favorite` | — | `{favorited: bool}` |
| POST | `/api/admin/templates/[id]` | `Partial<Template>` | `{ok: true, template}` |

All endpoints:
- Require auth (`dataGetUser()`) or admin (for `/api/admin/`)
- Wrap with `try/catch` + `NextResponse` per existing pattern
- Use Zod for body validation

---

## Page changes

### `/templates` (landing)
New sections in order:
1. **Hero** — title + intro
2. **Top picks for you** (5 cards, popularity-sort)
3. **New this month** (5 cards, lastUpdated-sort)
4. **Favorites** (only if user has any) — 4 cards
5. **Browse by category** — current CategoryGrid (18 sub-cards)
6. **Templates by collection** — 3 collection cards

### `/templates?cat=X`
- **Hero + breadcrumb** at top
- **3 sub-categories** grid (CategoryGrid with `parent={cat}`)
- **Templates in this category** — pre-filtered list
- **"View all in Marketing →"** link → back to `/templates`

### `/templates?cat=X&sub=Y`
- **Hero + breadcrumb** at top (Templates / Cat / Sub)
- **Templates in this sub** — pre-filtered
- **"View all in [Cat] →"** link

### `/templates?tag=X`
- **Hero + breadcrumb** (Templates / Tag)
- **Templates with this tag** — pre-filtered

### `/templates/[id]` (detail modal)
- Existing structure preserved
- New metadata: language flag, difficulty stars, related templates
  section, "Last updated" line
- 4 related cards at bottom of main column

### `/templates/collections/[id]`
- New page: hero + list of templates in the collection

### `/admin/templates`
- New gated admin page

### `/templates/recent` (already shipped in PR #35)
- No change

---

## File changes summary

### New files (~12)

```
src/lib/templates-helpers.ts
src/lib/templates-analytics.ts
src/lib/templates-similar.ts
src/lib/templates-meta.ts
src/data/templates-collections.ts
src/data/related-templates.ts
src/components/templates/detail/
  ├─ index.tsx
  ├─ TemplateHeader.tsx
  ├─ TemplatePrompt.tsx
  ├─ TemplateChangelog.tsx
  ├─ TemplateRelated.tsx
  ├─ TemplateCTASidebar.tsx
  ├─ CopyButton.tsx
  ├─ StatusBadge.tsx
  └─ useTypewriter.ts
  └─ useHologramTilt.ts
src/app/api/templates/[id]/track/route.ts
src/app/api/templates/[id]/favorite/route.ts
src/app/api/admin/templates/[id]/route.ts
src/app/admin/templates/page.ts
src/app/admin/templates/[id]/page.ts
src/app/templates/collections/[id]/page.ts
scripts/templates-backfill.ts
```

### Modified files (~6)

```
src/data/templates.ts                       (add 6 fields)
src/lib/db.ts                                (add 2 tables)
src/components/templates/TemplatesBrowser.tsx (remove dead state, fix data flow)
src/components/templates/TemplateDetailModal.tsx (delegates to detail/*)
src/app/templates/page.tsx (add new sections)
src/app/templates/recent/page.tsx (optional: similar tweaks)
```

### Deleted files
None.

---

## Performance considerations

- `getPopularity(id)` runs on every track write — adds one indexed
  COUNT to `template_uses`. The `idx_template_uses_template_id`
  index makes this O(log n).
- `TemplatesBrowser` memoizes `filtered` by `[cat, qDebounced,
  urlTag, sort, initialSubCategory]`. Adding `initialCategory` to
  the deps is a one-line change.
- "Popular this week" uses a single SQL query with a 7-day window.
  The query is cached on the `data/templates.ts` module reload
  (next page nav), not on every request.
- Sub-component extraction in Stage B shrinks the bundled
  TemplatesBrowser→TemplateDetailModal path. The modal becomes
  a thin orchestrator (50 LOC), and each sub-component is its
  own chunk.

---

## Security considerations

- `/api/templates/[id]/track` accepts unauthenticated POSTs (it
  logs the user_id if available, null otherwise). No rate limiting
  on tracks — abuse could spam inserts. We rely on the page-level
  origin check (only our own `/templates/[id]` and the modal POST
  there). A future hardening pass should add rate limiting (e.g.
  100 tracks/IP/hour via the existing `lib/ratelimit.ts`).
- `/api/templates/[id]/favorite` is auth-gated. Users can only
  favorite / un-favorite their own list.
- `/api/admin/templates/[id]` is role-gated. Returns 403 for
  non-admin users even if they know the URL.
- No PII in `template_uses` (just user_id, action, template_id).
  Foreign-keyed to `users` (delete cascade).
- `relatedTemplateIds` is array — stored in JSON inside the data
  file (not a column), which is fine for our small set.

---

## Testing approach

- Unit tests for `lib/templates-helpers.ts` (tag normalization,
  filtering logic) — fast, pure functions.
- Unit tests for `lib/templates-analytics.ts` (popularity score
  calc, edge cases for empty data).
- Component tests for `TemplateBrowser` (filter, sort, empty
  state) using vitest + testing-library (existing test infra).
- Component tests for `CopyButton` (state transitions, clipboard
  fallback).
- API integration tests for the new routes using the existing
  `src/lib/test-utils` (or a fresh small helper).
- Manual smoke test on `/admin/templates` for edit flow.

---

## Acceptance criteria

After the implementation, the following must hold:

1. The `TemplatesBrowser` file is under 250 LOC (down from
   332), and `TemplateDetailModal` is under 200 LOC (down from
   931), with the 6 extracted files each < 300 LOC.
2. Every template in the catalog has all 6 new fields populated
   (no `undefined`).
3. `getSimilar(id, 4)` returns 4 templates in under 1ms for the
   current 105-template dataset.
4. `/templates` shows top picks + new this month + favorites
   + sub-categories + collections in that order.
5. `/admin/templates` lists all 105 templates in a table that
   sorts and filters in under 200ms.
6. Tracking requests do not block the user-facing page (fire-
   and-forget).
7. No new TypeScript or ESLint errors.

---

## Out-of-scope follow-ups (deferred)

- A/B testing prompts (Idea 10)
- Multi-language template content
- Template difficulty time estimate
- Admin bulk operations (publish / unpublish many at once)
- Template analytics dashboard (separate from list)
- Real-time popularity recalculation (cron is good enough for v1)
- Auto-suggest tags from prompt body
- Saved searches per user

These can be future PRs.
