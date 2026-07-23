import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { TemplateCard } from '@/components/templates/TemplateCard';
import { findCollection, collectionTemplates, COLLECTIONS } from '@/data/templates-collections';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { id } = await params;
  const c = findCollection(id);
  if (!c) return { title: 'Collection không tìm thấy · PrompTesseract' };
  return {
    title: `${c.name} · Template collection · PrompTesseract`,
    description: c.blurb,
  };
}

export default async function CollectionPage({ params }: PageProps) {
  const { id } = await params;
  const collection = findCollection(id);
  if (!collection) notFound();

  const templates = collectionTemplates(collection);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <Link
          href="/templates"
          className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" />
          Tất cả templates
        </Link>

        <header className="mt-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Collection · {templates.length} template
          </p>
          <h1 className="mt-1 font-serif text-3xl font-light tracking-tight text-foreground sm:text-4xl">
            {collection.name}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{collection.blurb}</p>
        </header>

        <section className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((t) => (
            <TemplateCard key={t.id} template={t} />
          ))}
        </section>

        <section className="mt-16">
          <h2 className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Collection khác
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {COLLECTIONS.filter((c) => c.id !== collection.id).map((c) => (
              <Link
                key={c.id}
                href={`/templates/collections/${c.id}`}
                className="rounded-2xl border border-border/60 bg-card/30 p-4 transition hover:border-primary/40 hover:bg-primary/5"
              >
                <p className="text-sm font-semibold">{c.name}</p>
                <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{c.blurb}</p>
              </Link>
            ))}
          </div>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}