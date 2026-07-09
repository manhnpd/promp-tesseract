import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { TemplatesBrowser } from '@/components/templates/TemplatesBrowser';

export const metadata = {
  title: 'Templates · Prompt mẫu có sẵn',
  description:
    '50+ prompt template được tuyển chọn cho marketing, content, engineering, sales, support, research. Một click để dùng.',
};

export default function TemplatesPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold sm:text-4xl">Templates</h1>
            <p className="mt-2 max-w-2xl text-muted-foreground">
              Bộ sưu tập prompt mẫu có sẵn — một click để dùng, tự động tối ưu theo framework.
              Bạn có thể tuỳ chỉnh lại sau.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            + Tạo prompt mới
          </Link>
        </div>

        <div className="mt-8">
          <TemplatesBrowser />
        </div>
      </main>
      <Footer />
    </>
  );
}