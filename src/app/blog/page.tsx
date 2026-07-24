import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { listBlogPosts } from '@/lib/blog';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { RelativeTimeLazy } from '@/components/ui/RelativeTimeLazy';

// Blog index: posts are static content. `getServerLocale` is only
// called inside `generateMetadata` so the page body stays sync — the
// surrounding chrome (HTML, layout, paragraphs) is eligible for ISR
// caching once any future refactor moves the shared `Header` cookie
// read behind a `Suspense` boundary. `revalidate` is declared now so
// the route is wired up for that lift-and-shift.
export const revalidate = 3600;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('Blog — Kỹ thuật viết prompt AI', locale)} · PrompTesseract`,
    description:
      'Hướng dẫn kỹ thuật viết prompt cho AI (ChatGPT, Claude, Gemini) bằng tiếng Việt. CO-STAR, CRISPE, RISEN, APE framework và các mẹo thực chiến.',
    keywords: ['prompt engineering', 'viết prompt AI', 'CO-STAR', 'CRISPE', 'tiếng Việt'],
  };
}

export default function BlogIndexPage() {
  const posts = listBlogPosts();

  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <header className="mb-10 text-center">
          <p className="text-sm font-medium text-primary">Blog PrompTesseract</p>
          <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
            Kỹ thuật viết prompt AI cho người Việt
          </h1>
          <p className="mt-4 text-balance text-muted-foreground">
            Hướng dẫn thực chiến, framework chuẩn (CO-STAR, CRISPE, RISEN, APE), và case study
            thực tế giúp bạn viết prompt chuyên nghiệp.
          </p>
        </header>

        <div className="space-y-4">
          {posts.map((post) => (
            <Link
              key={post.slug}
              href={`/blog/${post.slug}`}
              className="block rounded-lg border border-border bg-card p-6 transition-colors hover:bg-secondary/40"
            >
              <p className="text-xs text-muted-foreground">
                <RelativeTimeLazy from={post.publishedAt} /> · {post.readingMinutes} phút đọc
              </p>
              <h2 className="mt-2 text-xl font-semibold tracking-tight">{post.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{post.description}</p>
              <p className="mt-3 text-xs font-medium text-primary">Đọc tiếp →</p>
            </Link>
          ))}
        </div>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center">
          <h3 className="text-lg font-semibold">Bạn muốn viết prompt tốt hơn?</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            PrompTesseract tự động áp dụng các framework này cho bạn — chỉ cần gõ prompt thô.
          </p>
          <Link
            href="/"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Dùng thử miễn phí →
          </Link>
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
