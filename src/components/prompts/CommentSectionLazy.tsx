'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the gallery CommentSection.
 *
 * CommentSection is 373 lines of nested comments + reply editor + edit/delete
 * flows + useToast + useT + 7 lucide-react icons. On /gallery/[id] (the
 * public prompt view) it's the largest single client dep: it pulls in
 * the entire comment tree state, the textarea editor, and the deletion
 * confirmation flow. Most public viewers scroll past it without scrolling,
 * so it makes a strong lazy candidate.
 *
 * The wrapping page is a server component with no `export const dynamic`.
 * Aliasing the import as `nextDynamic` is defensive. Since this is a
 * 'use client' file, the `next/dynamic` import is allowed (no shadow
 * trap even if the page later adds `export const dynamic`).
 */
const CommentSection = nextDynamic(
  () =>
    import('@/components/prompts/CommentSection').then((m) => m.CommentSection),
  {
    ssr: false,
    loading: () => (
      <div className="space-y-2">
        <div className="h-4 w-32 animate-pulse rounded bg-secondary" />
        <div className="h-16 animate-pulse rounded-lg bg-secondary/40" />
      </div>
    ),
  },
);

interface Props {
  promptId: ComponentProps<typeof CommentSection>['promptId'];
}

export function CommentSectionLazy(props: Props) {
  return <CommentSection {...props} />;
}
