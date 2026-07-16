/**
 * Curated "collections" — themed bundles of 2-4 templates that solve
 * a single workflow. Surfaced on /templates/collections/[id] and as
 * cards on the home /templates page.
 *
 * IDs are stable and URL-safe. `icon` is a lucide icon name (consumed
 * lazily in the components).
 */
import type { Template } from '@/data/templates';
import { TEMPLATES } from '@/data/templates';

export interface TemplateCollection {
  id: string;
  name: string;
  blurb: string;
  icon: string;
  templateIds: string[];
  /** ISO date */
  createdAt: string;
}

export const COLLECTIONS: TemplateCollection[] = [
  {
    id: 'email-marketing-starter',
    name: 'Email Marketing Starter',
    blurb:
      'Bộ 3 template cho email marketing: cold outreach, trial activation, abandoned cart.',
    icon: 'mail',
    templateIds: ['em-b2b-cold-first-touch', 'em-trial-activation-3', 'em-cart-abandon'],
    createdAt: '2026-07-16',
  },
  {
    id: 'b2b-sales-pack',
    name: 'B2B Sales Pack',
    blurb:
      'Cold call + LinkedIn connection + closing objection — pack đầy đủ cho sales B2B.',
    icon: 'phone',
    templateIds: ['so-cold-call-60s', 'so-linkedin-connection', 'cl-objection-price'],
    createdAt: '2026-07-16',
  },
  {
    id: 'pm-onboarding',
    name: 'PM Onboarding Kit',
    blurb:
      'Documentation + user research + market analysis — pack cho Product Manager mới vào dự án.',
    icon: 'book-open',
    templateIds: ['dc-onboarding', 'ur-interview-45', 'ma-competitive'],
    createdAt: '2026-07-16',
  },
  {
    id: 'content-quickstart',
    name: 'Content Quickstart',
    blurb: '2 SEO blog + 1 newsletter — pack content marketing khởi đầu nhanh.',
    icon: 'file-text',
    templateIds: ['bl-seo-blog-1500', 'bl-listicle-top-10', 'nl-weekly-digest'],
    createdAt: '2026-07-16',
  },
  {
    id: 'engineering-standup',
    name: 'Engineering Standup',
    blurb:
      'PR review + incident postmortem + documentation — pack chuẩn cho dev team hàng ngày.',
    icon: 'git-pull-request',
    templateIds: ['cr-pr-review', 'in-postmortem', 'dc-readme'],
    createdAt: '2026-07-16',
  },
];

export function findCollection(id: string): TemplateCollection | undefined {
  return COLLECTIONS.find((c) => c.id === id);
}

/**
 * Resolve the templates in a collection, in order, dropping any IDs
 * that no longer exist in the data file.
 */
export function collectionTemplates(c: TemplateCollection): Template[] {
  const seen = new Set<string>();
  const out: Template[] = [];
  for (const id of c.templateIds) {
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) continue;
    if (seen.has(id)) continue;
    out.push(t);
    seen.add(id);
  }
  return out;
}