'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';
import type { Template } from '@/data/templates';
import type { TemplateAuthState } from '@/components/templates/detail/TemplateHeader';
import type { TemplateStats } from '@/components/templates/detail/TemplateCTASidebar';

/**
 * Thin client-side wrapper around `TemplateDetailModal` so the heavy
 * 266-line modal (and its lucide-react / useT() / Toast deps) ship
 * in a lazy chunk instead of the /templates/[id] First Load JS.
 *
 * The route's `export const dynamic = 'force-dynamic'` lives on the
 * server-component page — importing `nextDynamic` from this 'use
 * client' file means there's no name collision; we still alias the
 * import as `nextDynamic` defensively in case future refactors move
 * the route config here too.
 *
 * All props the modal accepts are serializable (plain Template
 * objects + literal stats/authState) so the server component page
 * passes them straight through without any transformation.
 */
const TemplateDetailModal = nextDynamic(
  () =>
    import('@/components/templates/TemplateDetailModal').then(
      (m) => m.TemplateDetailModal,
    ),
  { ssr: false, loading: () => null },
);

type ModalProps = ComponentProps<typeof TemplateDetailModal>;

interface Props {
  template: Template;
  related: ModalProps['related'];
  stats: TemplateStats;
  authState: TemplateAuthState;
}

export function TemplateDetailModalClient(props: Props) {
  return <TemplateDetailModal {...props} />;
}