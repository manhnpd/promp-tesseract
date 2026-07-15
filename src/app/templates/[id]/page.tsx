import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { findTemplate, TEMPLATES, type Template } from '@/data/templates';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { TemplateActions } from './TemplateActions';
import { TEMPLATE_CATEGORIES } from '@/data/templates';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const t = findTemplate(id);
  if (!t) return { title: 'Template không tìm thấy · PrompTesseract' };
  return {
    title: `${t.title} · Template · PrompTesseract`,
    description: t.blurb,
  };
}

export default async function TemplateDetailPage({ params }: PageProps) {
  const { id } = await params;
  const template = findTemplate(id);
  if (!template) notFound();

  // Related: same category, exclude self, max 3
  const related: Template[] = TEMPLATES.filter(
    (t) => t.id !== template.id && t.category === template.category,
  ).slice(0, 3);

  const categoryMeta = TEMPLATE_CATEGORIES.find((c) => c.id === template.category);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
        {/* Breadcrumb */}
        <Link
          href="/templates"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          ← Tất cả templates
        </Link>

        {/* Header */}
        <header className="mt-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full bg-primary/15 px-2 py-0.5 font-semibold uppercase tracking-wide text-primary">
              {template.framework ?? 'general'}
            </span>
            <span className="text-muted-foreground">
              {categoryMeta?.icon} {categoryMeta?.name ?? template.category}
            </span>
          </div>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{template.title}</h1>
          <p className="mt-2 text-base text-muted-foreground">{template.blurb}</p>
        </header>

        {/* Full prompt */}
        <section className="mt-8 rounded-2xl border border-border bg-card/60 p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Prompt
            </h2>
            <TemplateActions template={template} />
          </div>
          <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-border/60 bg-secondary/30 p-4 text-sm leading-relaxed text-foreground">
            {template.prompt}
          </pre>
          {template.tags.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {template.tags.map((t) => (
                <Link
                  key={t}
                  href={`/templates?tag=${encodeURIComponent(t)}`}
                  className="rounded-full bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-primary/10 hover:text-primary"
                >
                  #{t}
                </Link>
              ))}
            </div>
          ) : null}
        </section>

        {/* Related */}
        {related.length > 0 ? (
          <section className="mt-10">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Template cùng chủ đề
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((t) => (
                <TemplateCard key={t.id} template={t} />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
