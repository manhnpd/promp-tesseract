import type { Template } from '@/data/templates';

/**
 * Stage E will replace this placeholder with the related-template grid.
 * Keep the resolved IDs mounted so that work can happen without changing
 * the modal orchestrator again.
 */
export function TemplateRelated({ related }: { related: Template[] }) {
  if (related.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-related-template-ids={related.map((template) => template.id).join(',')}
    />
  );
}
