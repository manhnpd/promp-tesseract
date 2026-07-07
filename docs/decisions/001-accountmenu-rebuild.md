# AccountMenu Rebuild — Single-Layer Liquid Glass

**Date:** 2026-07-07
**Status:** Design approved (Approach A)
**Branch:** main
**Component:** `src/components/auth/AccountMenu.tsx`

## Problem

Previous attempts at a macOS-style liquid glass panel accumulated too many overlapping effects (backdrop-filter + box-shadow + ::before conic-gradient + filter: drop-shadow + separate contextual backdrop div). Each effect has different `clip-path` semantics:
- `box-shadow` is NEVER clipped by clip-path → blue glow leaked past the right border
- `filter: drop-shadow` IS clipped by clip-path → contained (this worked)
- `::before` with `inset: -1.5px` extends 1.5px past the element
- The contextual backdrop div had its own 36px blur that extended past its bounds

Debugging this was whack-a-mole — fixing one leak revealed another.

## Solution: Single-Layer Approach

**Exactly ONE element** (the panel) does everything. No ::before, no separate backdrop div, no filter: drop-shadow in keyframes, no box-shadow extending outside.

### Final panel structure

```tsx
<>
  {open ? (
    <div
      role="menu"
      className={cn(
        'absolute right-0 z-50 mt-2 w-64 rounded-xl border p-1.5',
        'bg-card/15 border-white/20 dark:bg-popover/15 dark:border-white/10',
        'animate-fade-up motion-reduce:animate-none',
      )}
      style={{
        WebkitBackdropFilter: 'blur(28px) saturate(180%)',
        backdropFilter: 'blur(28px) saturate(180%)',
        WebkitBackdropFilter: 'var(--webkit-bg-filter, none)',  // fallback
        // Three layers of containment — any one alone leaks in some
        // browser/case, all three together are bulletproof:
        clipPath: 'inset(0 round 0.75rem)',
        contain: 'paint layout style',
        isolation: 'isolate',
        // Subtle floating bob (transform-only, naturally clipped):
        animation: 'panel-float 4.5s ease-in-out infinite',
      }}
    >
      <Header ... />
      <Items ... />
      <Logout ... />
    </div>
  ) : null}
</>
```

### What's REMOVED from the previous version
- The separate `backdrop scrim` div (was a sibling of the panel)
- The `::before` pseudo with conic-gradient ring
- The `panel-glow-pulse` keyframe with `filter: drop-shadow`
- The `box-shadow` Tailwind class (was 64px blur, extended past border)
- The `ring-rotate` keyframe
- The `panel-liquid-float` / `panel-glow` / `panel-liquid-border` global classes

### What's KEPT
- The panel's own `backdrop-filter: blur(28px) saturate(180%)` — produces the macOS glass tint
- The `bg-card/15` — barely-there translucent fill so the glass tints with whatever's behind
- A simple 1px white border at 20% alpha — defines the panel edge
- The `panel-float` keyframe (transform-only) — gentle vertical bob
- The header section + items + logout button (no changes inside the panel)
- The existing keyboard (ESC) and outside-click close behavior
- The backdrop scrim for layer separation is GONE — the user said earlier that the panel's own contextual blur behind it was what they wanted

### Three-layer containment (any one alone is insufficient)

| Layer | Purpose | What it does |
|---|---|---|
| `clip-path: inset(0 round 0.75rem)` | Clip everything inside the panel to the rounded rectangle | Clips backdrop-filter output, drop-shadows, ::before, and content |
| `contain: paint layout style` | Tell the browser "this element is self-contained" | Prevents parent styles from leaking in or child paint from leaking out |
| `isolation: isolate` | Create a new stacking context | Ensures `z-index` and `backdrop-filter` don't conflict with siblings |

### Browser support

- `clip-path: inset(...)` — all modern browsers
- `contain: paint` — Chrome 52+, Firefox 68+, Safari 11.1+
- `isolation: isolate` — all modern browsers
- `backdrop-filter` — Chrome 76+, Firefox 103+, Safari 9+ (with -webkit- prefix)

For Safari < 18, the `-webkit-backdrop-filter` prefix is used as a fallback in the inline style.

## What was REMOVED (final state of AccountMenu.tsx)

The component structure after the rebuild is essentially the same as the original (pre-glass) version, with ONLY:
- A single `className` on the panel that adds the glass classes
- An `inline style` on the panel that adds the 3-layer containment + heavy backdrop-filter
- An `animate-fade-up` (was already there) — replaced with `animate-fade-in` if needed
- The `panel-float` keyframe in globals.css is a simple 4.5s translateY loop

No other CSS changes needed. The panel's own `backdrop-filter` does all the work.

## Verification

After implementation:
- Open /login as admin → click avatar → menu opens
- Panel: glass with subtle border, no glow leaking past border
- Hover over panel: animation pauses (interaction-friendly)
- Press ESC: closes
- Click outside panel: closes
- No console errors related to backdrop-filter or clip-path

## Files to change

- `src/components/auth/AccountMenu.tsx` — full rewrite of the popover section
- `src/app/globals.css` — remove all `.account-menu-panel` overrides, `.panel-liquid-*`, `.panel-glow`, `.ring-rotate` keyframe; keep only `panel-float`

That's it. Two files, one focused change each.
