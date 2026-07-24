import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { getBlogPost, type BlogPostMeta } from '@/lib/blog';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { RelativeTimeLazy } from '@/components/ui/RelativeTimeLazy';

function getBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
}

function BlogArticleSchema({ post, baseUrl }: { post: BlogPostMeta; baseUrl: string }) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.publishedAt,
    inLanguage: 'vi-VN',
    keywords: post.keywords.join(', '),
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `${baseUrl}/blog/${post.slug}`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'PrompTesseract',
      url: baseUrl,
    },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
    />
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) return { title: 'Bài viết không tồn tại' };
  return {
    title: `${post.title} · PrompTesseract Blog`,
    description: post.description,
    keywords: post.keywords.join(', '),
    alternates: { canonical: `${getBaseUrl()}/blog/${post.slug}` },
    openGraph: {
      type: 'article',
      title: post.title,
      description: post.description,
      url: `${getBaseUrl()}/blog/${post.slug}`,
      locale: 'vi_VN',
      siteName: 'PrompTesseract',
      publishedTime: post.publishedAt,
    },
  };
}

export default async function RisenPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  if (!post) notFound();
  const locale = await getServerLocale();
  const t = (k: string) => serverT(k, locale);
  const base = getBaseUrl();

  return (
    <>
      <BlogArticleSchema post={post} baseUrl={base} />
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <nav className="text-sm text-muted-foreground">
          <Link href="/blog" className="hover:underline">
            ← {t('nav.blog')}
          </Link>
        </nav>

        <article className="prose prose-slate dark:prose-invert mt-6 max-w-none">
          <header className="not-prose mb-8">
            <p className="text-sm font-medium text-primary">Prompt Engineering</p>
            <h1 className="mt-2 text-balance text-3xl font-bold tracking-tight sm:text-4xl">
              {post.title}
            </h1>
            <p className="mt-3 text-sm text-muted-foreground">
              <RelativeTimeLazy from={post.publishedAt} /> · {post.readingMinutes} phút đọc
            </p>
          </header>

          <p>
            Bạn đã thử{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            và thấy nó tuyệt cho content marketing, nhưng khi muốn AI <strong>làm theo một quy
            trình nhiều bước</strong> — ví dụ viết code, xử lý task lặp lại, chạy workflow — thì
            kết quả vẫn lan man? Đó là lúc bạn cần <strong>RISEN</strong>.
          </p>

          <h2>RISEN là gì?</h2>
          <p>
            RISEN là framework được thiết kế cho các task <strong>có quy trình rõ ràng, có thể lặp
            lại, và đòi hỏi AI ra output có cấu trúc đầu vào - đầu ra cụ thể</strong>. Tên gọi là
            viết tắt của 5 thành phần:
          </p>
          <ul>
            <li>
              <strong>R</strong> — <em>Role</em> (Vai trò)
            </li>
            <li>
              <strong>I</strong> — <em>Instructions</em> (Hướng dẫn chung)
            </li>
            <li>
              <strong>S</strong> — <em>Steps</em> (Các bước thực hiện)
            </li>
            <li>
              <strong>E</strong> — <em>End goal</em> (Mục tiêu cuối)
            </li>
            <li>
              <strong>N</strong> — <em>Narrowing</em> (Ràng buộc / Giới hạn)
            </li>
          </ul>

          <h2>Tại sao RISEN phù hợp với workflow và code?</h2>
          <p>
            Điểm khác biệt cốt lõi của RISEN so với CO-STAR / CRISPE là nó <strong>tách riêng phần
            "Steps"</strong> — tức là yêu cầu AI phải làm theo một quy trình nhiều bước, chứ không
            chỉ tạo ra output một lần. Điều này cực kỳ quan trọng với:
          </p>
          <ol>
            <li>
              <strong>Workflow tự động</strong> — bạn muốn AI phân tích dữ liệu CRM, gọi API, rồi
              sinh báo cáo theo format cố định.
            </li>
            <li>
              <strong>Code</strong> — bạn muốn AI phải refactor function, chạy test, rồi tối ưu.
            </li>
            <li>
              <strong>Task lặp lại</strong> — hằng ngày phải chạy cùng một quy trình với input
              khác nhau (summarize email, format dữ liệu, generate ticket).
            </li>
            <li>
              <strong>Quy trình QA / review</strong> — kiểm tra code, content, hoặc hợp đồng theo
              checklist nhiều bước.
            </li>
          </ol>
          <p>
            Với các task này, nếu bạn chỉ dùng{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>
            , AI sẽ trả lời một cách "tự do" và dễ bỏ sót bước. RISEN bắt buộc AI phải tuân thủ{' '}
            <strong>Steps</strong> bạn đặt ra.
          </p>

          <h2>Giải thích từng thành phần</h2>

          <h3>R — Role (Vai trò)</h3>
          <p>
            Tương tự "Capacity/Role" trong CRISPE: AI đóng vai gì. Với RISEN, bạn nên chọn vai trò
            <strong> gắn liền với hành động</strong> — ví dụ "senior backend engineer", "data
            engineer chuyên ETL", "DevOps engineer".
          </p>

          <h3>I — Instructions (Hướng dẫn chung)</h3>
          <p>
            Khai báo <strong>nguyên tắc, công cụ, ràng buộc kỹ thuật</strong> chung cho cả quy
            trình. Ví dụ: "Luôn dùng TypeScript, ESM module, không dùng any". Đây là phần "policy"
            áp dụng cho mọi bước.
          </p>

          <h3>S — Steps (Các bước thực hiện)</h3>
          <p>
            Phần quan trọng nhất của RISEN: liệt kê <strong>từng bước một cách đánh số</strong>.
            AI phải đi đúng thứ tự, không được skip. Ví dụ:
          </p>
          <pre>
            <code>{`Bước 1: Đọc file JSON đầu vào.
Bước 2: Validate schema.
Bước 3: Transform dữ liệu theo rule X.
Bước 4: Ghi ra file CSV.
Bước 5: Log kết quả.`}</code>
          </pre>

          <h3>E — End goal (Mục tiêu cuối)</h3>
          <p>
            Mô tả <strong>output cuối cùng trông như thế nào</strong>. Phải đủ cụ thể để AI biết
            "xong" là xong. Ví dụ: "Trả về bảng Markdown 5 cột, có tổng cuối bảng".
          </p>

          <h3>N — Narrowing (Ràng buộc / Giới hạn)</h3>
          <p>
            Phần này thu hẹp output: "không dùng thư viện ngoài", "không quá 200 từ", "không dùng
            từ tiếng Anh nếu có từ tiếng Việt tương đương", "không log dữ liệu nhạy cảm".
          </p>

          <h2>Ví dụ thực tế: Prompt "refactor function"</h2>
          <p>
            <strong>Trước</strong> (prompt tự do — AI trả lời chung chung):
          </p>
          <pre>
            <code>{`Refactor function này cho tôi.`}</code>
          </pre>
          <p>
            <strong>Sau</strong> (dùng RISEN — output có thể áp dụng ngay):
          </p>
          <pre>
            <code>{`ROLE: Bạn là senior TypeScript engineer, chuyên clean code và test-driven
development.

INSTRUCTIONS:
- Dùng TypeScript 5.x, ESM, strict mode.
- Code phải có unit test (Vitest) cho mọi branch.
- Không dùng any; nếu cần, dùng unknown + type guard.
- Đặt tên biến rõ ràng, không viết tắt.

STEPS:
1. Đọc function được cung cấp và xác định input/output contract.
2. Phân tích edge cases (null, undefined, empty array, throw).
3. Refactor function theo các best practice (single responsibility, pure function
   nếu có thể).
4. Viết unit test cho ít nhất 5 case: happy path, null input, empty input,
   throw case, boundary value.
5. Đề xuất 2 cách tối ưu performance (nếu có).

END GOAL: Trả về:
- File function đã refactor.
- File test tương ứng.
- Bảng diff so sánh trước/sau (cột: behavior, performance, readability).

NARROWING:
- Không thêm dependency mới.
- Không thay đổi public API của function.
- Tổng độ dài code mới không quá 150% code cũ (trừ khi có lý do chính đáng).`}</code>
          </pre>

          <h2>Khi nào KHÔNG nên dùng RISEN?</h2>
          <ul>
            <li>
              Khi task <strong>sáng tạo, không có quy trình cố định</strong> (viết content, brainstorm)
              — dùng{' '}
              <Link
                href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
                className="text-primary hover:underline"
              >
                CO-STAR
              </Link>{' '}
              sẽ tự nhiên hơn.
            </li>
            <li>
              Khi bạn muốn AI <strong>tự đề xuất cách làm</strong> (open-ended research) — dùng{' '}
              <Link
                href="/blog/crispe-framework-huong-dan-cho-nguoi-moi"
                className="text-primary hover:underline"
              >
                CRISPE
              </Link>
              .
            </li>
            <li>
              Khi bạn chỉ cần một prompt ngắn 1-2 dòng — dùng{' '}
              <Link
                href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
                className="text-primary hover:underline"
              >
                APE
              </Link>
              .
            </li>
          </ul>

          <h2>So sánh nhanh với các framework khác</h2>
          <div className="not-prose my-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 text-left">Framework</th>
                  <th className="py-2 text-left">Tốt cho</th>
                  <th className="py-2 text-left">Điểm khác biệt</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CO-STAR</td>
                  <td className="py-2">Content, email, marketing</td>
                  <td className="py-2">Cấu trúc phẳng, dễ nhớ</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CRISPE</td>
                  <td className="py-2">Nghiên cứu, phân tích dài</td>
                  <td className="py-2">Có Insight + Experiment</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">RISEN</td>
                  <td className="py-2">Code, workflow, task lặp lại</td>
                  <td className="py-2">Có Steps + Narrowing, ép quy trình</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">APE</td>
                  <td className="py-2">Prompt ngắn, prototype nhanh</td>
                  <td className="py-2">Chỉ 3 thành phần</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>Áp dụng RISEN trong PrompTesseract</h2>
          <p>
            Trong PrompTesseract, bạn chọn framework <strong>RISEN</strong>, điền 5 trường
            (Role, Instructions, Steps, End goal, Narrowing) rồi bấm <strong>Tối ưu prompt</strong>.
            Hệ thống tự ghép thành prompt hoàn chỉnh, hỗ trợ cả Claude, GPT và Gemini.
          </p>
          <ol>
            <li>
              Vào{' '}
              <Link
                href="/?example=refactor+function+TypeScript+cho+tôi&autorun=1"
                className="text-primary hover:underline"
              >
                trang chủ
              </Link>
              , chọn framework <strong>RISEN</strong>.
            </li>
            <li>Điền Role, Instructions, Steps (từng bước một), End goal, Narrowing.</li>
            <li>Bấm "Tối ưu prompt" — AI trả về prompt hoàn chỉnh.</li>
            <li>Nếu Steps quá nhiều, dùng tính năng "Refine" để AI rút gọn còn 3-5 bước cốt lõi.</li>
          </ol>

          <h2>FAQ — Câu hỏi thường gặp</h2>

          <h3>Steps nên liệt kê bao nhiêu bước?</h3>
          <p>
            Tùy task — thường 3-7 bước. Quá ít thì không khác gì CO-STAR; quá nhiều thì AI dễ
            "lạc" và bỏ sót. Mỗi bước nên <strong>là một hành động rõ ràng</strong>, không phải
            một ý tưởng chung chung.
          </p>

          <h3>Có thể dùng RISEN cho content marketing không?</h3>
          <p>
            Được, nhưng thường không cần —{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            gọn hơn cho content. RISEN chỉ thực sự tỏa sáng khi có quy trình nhiều bước cần ép AI
            tuân thủ.
          </p>

          <h3>Narrowing có khác gì Instructions không?</h3>
          <p>
            <strong>Instructions</strong> là nguyên tắc xuyên suốt (dùng TypeScript, viết test).
            <strong> Narrowing</strong> là giới hạn cụ thể cho output (không quá 200 từ, không
            thêm dependency). Hai phần bổ sung cho nhau chứ không trùng.
          </p>
        </article>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center not-prose">
          <h3 className="text-lg font-semibold">Dùng RISEN ngay</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            PrompTesseract hỗ trợ RISEN — bạn chỉ cần liệt kê các bước, AI sẽ tuân thủ đúng quy trình.
          </p>
          <Link
            href="/?example=refactor+function+TypeScript+cho+tôi&autorun=1"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Thử RISEN miễn phí →
          </Link>
        </div>

        <nav className="mt-10 border-t border-border/40 pt-6 text-sm">
          <Link href="/blog" className="text-muted-foreground hover:text-foreground">
            ← Xem tất cả bài viết
          </Link>
        </nav>
      </main>
      <LandingFooter />
    </>
  );
}
