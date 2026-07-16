import { describe, it, expect } from 'vitest';
import { getSimilar } from '@/lib/templates-similar';
import { TEMPLATES } from '@/data/templates';

describe('getSimilar', () => {
  it('returns up to N templates', () => {
    const r = getSimilar('mkt-saas-cold-outreach', 4);
    expect(r.length).toBeLessThanOrEqual(4);
    expect(r.length).toBeGreaterThan(0);
  });

  it('excludes the queried template from results', () => {
    const r = getSimilar('mkt-saas-cold-outreach', 4);
    expect(r.some((t) => t.id === 'mkt-saas-cold-outreach')).toBe(false);
  });

  it('falls back to same sub-category when no relatedTemplateIds', () => {
    const target = TEMPLATES.find((t) => t.id === 'vp-youtube-tutorial-8min');
    expect(target).toBeDefined();
    expect(target?.relatedTemplateIds?.length ?? 0).toBe(0);
    const r = getSimilar('vp-youtube-tutorial-8min', 4);
    expect(r.length).toBeGreaterThan(0);
    // All results should be in video-podcast sub-category (or
    // content parent) since this template has no relatedTemplateIds.
    for (const t of r) {
      expect(['video-podcast', 'content']).toContain(t.subCategory ?? t.category);
    }
  });

  it('returns empty array for unknown id', () => {
    expect(getSimilar('does-not-exist', 4)).toEqual([]);
  });

  it('respects explicit relatedTemplateIds when set', () => {
    const r = getSimilar('bl-seo-blog-1500', 4);
    expect(r.length).toBeGreaterThan(0);
    // First result should be one of the explicit pairings
    expect(['cnt-blog-seo', 'bl-listicle-top-10']).toContain(r[0]?.id);
  });
});