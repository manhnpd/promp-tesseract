'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the "Test prompt" button.
 *
 * TestButton is 115 lines of fetch + state + MagicRefine (the 100+ line
 * refinement editor). On /gallery/[id] it's a "press to try" feature —
 * the user has to click "Test prompt này" before any of this code runs.
 * Lifting it into a chunk keeps the public gallery detail page lean.
 *
 * The wrapping page is a server component with no `export const dynamic`.
 * Aliasing the import as `nextDynamic` is defensive. This is a 'use
 * client' file, so the `next/dynamic` import is allowed without
 * colliding with any route config.
 */
const TestButton = nextDynamic(
  () =>
    import('@/components/enhance/TestButton').then((m) => m.TestButton),
  {
    ssr: false,
    loading: () => (
      <div className="h-10 w-40 animate-pulse rounded-lg bg-secondary/40" />
    ),
  },
);

interface Props {
  prompt: ComponentProps<typeof TestButton>['prompt'];
  model?: ComponentProps<typeof TestButton>['model'];
  onPromptChange?: ComponentProps<typeof TestButton>['onPromptChange'];
}

export function TestButtonLazy(props: Props) {
  return <TestButton {...props} />;
}
