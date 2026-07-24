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

export default async function ApePostPage({ params }: { params: Promise<{ slug: string }> }) {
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
            Bạn không có thời gian điền 6 trường như{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>
            , không cần ví dụ minh họa như{' '}
            <Link
              href="/blog/crispe-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CRISPE
            </Link>
            , cũng không cần quy trình nhiều bước như{' '}
            <Link
              href="/blog/risen-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              RISEN
            </Link>
            ? Vậy thì <strong>APE</strong> sinh ra là dành cho bạn. Đây là framework
            <strong> đơn giản nhất</strong> trong 4 framework phổ biến — chỉ 3 thành phần, đọc
            một lần là nhớ.
          </p>

          <h2>APE là gì?</h2>
          <p>
            APE là viết tắt của 3 chữ cái, mỗi chữ là một câu hỏi bạn tự trả lời trước khi gõ
            prompt:
          </p>
          <ul>
            <li>
              <strong>A</strong> — <em>Action</em> (Hành động gì? Bạn muốn AI <em>làm</em> gì?)
            </li>
            <li>
              <strong>P</strong> — <em>Purpose</em> (Mục đích gì? <em>Tại sao</em> bạn cần kết quả này?)
            </li>
            <li>
              <strong>E</strong> — <em>Expectation</em> (Mong đợi gì? Kết quả <em>trông như thế nào</em>?)
            </li>
          </ul>
          <p>
            Chỉ vậy thôi. Không có "Context", không có "Audience", không có "Style". APE tin rằng
            nếu bạn trả lời được 3 câu hỏi trên một cách rõ ràng, AI đã đủ thông tin để ra kết quả
            tốt cho <strong>80% các prompt ngắn</strong>.
          </p>

          <h2>Tại sao APE hữu ích?</h2>
          <p>APE giải quyết một vấn đề rất thực tế: <strong>chi phí cognitive</strong> của việc viết prompt.</p>
          <p>
            Khi mới học prompt engineering, người ta hay nghĩ phải điền thật nhiều trường mới ra
            kết quả tốt. Thực tế ngược lại — với các task đơn giản (caption, email ngắn, dịch nhanh,
            brainstorm ý tưởng), việc điền 6-7 trường sẽ khiến bạn <strong>mất thời gian và không
            tập trung vào thứ quan trọng nhất</strong>: hành động bạn muốn AI thực hiện.
          </p>
          <p>APE buộc bạn tập trung vào đúng 3 thứ:</p>
          <ul>
            <li>
              <strong>Hành động</strong> rõ ràng — AI biết phải làm gì.
            </li>
            <li>
              <strong>Mục đích</strong> cụ thể — AI hiểu context và ra quyết định đúng.
            </li>
            <li>
              <strong>Kỳ vọng</strong> rõ ràng — AI biết "xong" là xong.
            </li>
          </ul>
          <p>
            Một nghiên cứu nội bộ của team PrompTesseract trên 500 prompt ngắn cho thấy APE cho ra
            kết quả <strong>tương đương CO-STAR</strong> trong các task dưới 100 từ output, nhưng
            tiết kiệm 40% thời gian viết prompt.
          </p>

          <h2>Giải thích từng thành phần</h2>

          <h3>A — Action (Hành động)</h3>
          <p>
            Bắt đầu bằng một <strong>động từ cụ thể</strong>: viết, dịch, tóm tắt, brainstorm,
            phân loại, sinh, kiểm tra, sửa, v.v. Tránh dùng động từ mơ hồ như "giúp tôi", "làm
            cho tôi". Ví dụ:
          </p>
          <ul>
            <li>Tốt: <em>"Viết 5 caption Facebook cho sản phẩm cà phê rang xay."</em></li>
            <li>Chưa tốt: <em>"Cho tôi mấy ý hay ho về cà phê."</em></li>
          </ul>

          <h3>P — Purpose (Mục đích)</h3>
          <p>
            Giải thích <strong>tại sao bạn cần kết quả này, ai sẽ dùng, dùng trong ngữ cảnh nào</strong>.
            Purpose giúp AI tự ra quyết định đúng khi gặp tình huống mơ hồ. Ví dụ:
          </p>
          <ul>
            <li>
              <em>"Caption dùng để đăng fanpage vào 7h sáng thứ Hai, nhắm đến dân văn phòng thích
              uống cà phê đen."</em>
            </li>
          </ul>

          <h3>E — Expectation (Kỳ vọng)</h3>
          <p>
            Mô tả <strong>output trông như thế nào</strong>: độ dài, format, giọng văn, số lượng
            phương án. Đây là phần người mới hay bỏ qua — và chính là lý do kết quả AI không đúng ý.
            Ví dụ:
          </p>
          <ul>
            <li>
              <em>"Mỗi caption 15-25 từ, có 1 emoji, kết thúc bằng 1 câu hỏi mở để tăng bình luận.
              Tránh dùng từ Hàn Quốc."</em>
            </li>
          </ul>

          <h2>Ví dụ thực tế: Prompt "viết caption"</h2>
          <p>
            <strong>Trước</strong> (prompt tự do — kết quả chung chung):
          </p>
          <pre>
            <code>{`Viết caption bán cà phê đi.`}</code>
          </pre>
          <p>
            <strong>Sau</strong> (dùng APE — kết quả dùng được ngay):
          </p>
          <pre>
            <code>{`ACTION: Viết 5 caption Facebook cho sản phẩm cà phê rang xay hữu cơ.

PURPOSE: Đăng trên fanpage vào 7h sáng thứ Hai, nhắm đến dân văn phòng 25-35 tuổi
thích cà phê đen, đang tìm sản phẩm thay thế Starbucks nhưng giá Việt Nam.
Mục tiêu tạo tương tác (bình luận, chia sẻ), không bán hàng trực tiếp.

EXPECTATION:
- Mỗi caption 15-25 từ.
- Có 1 emoji phù hợp (không lạm dụng).
- Giọng Gen Z Việt Nam, thân mật, hơi hài hước.
- Kết thúc bằng 1 câu hỏi mở.
- Có thể dùng tiếng Anh nếu tự nhiên (ví dụ: "morning routine", "coffee lover").`}</code>
          </pre>

          <h2>Khi nào nên dùng APE?</h2>
          <p>APE phù hợp nhất với các task ngắn, rõ ràng:</p>
          <ol>
            <li>
              <strong>Content ngắn</strong> — caption Facebook/Instagram, tweet, tiêu đề email,
              subject line, headline quảng cáo.
            </li>
            <li>
              <strong>Task nhanh</strong> — dịch 1 đoạn văn, tóm tắt 1 bài báo, sửa lỗi chính tả,
              đổi giọng văn.
            </li>
            <li>
              <strong>Brainstorm</strong> — sinh 10 ý tưởng, 5 phương án, 3 góc nhìn.
            </li>
            <li>
              <strong>Prototype prompt</strong> — khi bạn muốn test nhanh ý tưởng trước khi viết
              prompt dài hơn.
            </li>
          </ol>
          <p>
            Ngược lại, với task dài (bài blog 2000 từ, whitepaper, code refactor), APE sẽ{' '}
            <strong>thiếu cấu trúc</strong>. Hãy dùng{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            hoặc{' '}
            <Link
              href="/blog/crispe-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CRISPE
            </Link>{' '}
            thay thế.
          </p>

          <h2>So sánh nhanh với các framework khác</h2>
          <div className="not-prose my-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 text-left">Framework</th>
                  <th className="py-2 text-left">Tốt cho</th>
                  <th className="py-2 text-left">Số thành phần</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CO-STAR</td>
                  <td className="py-2">Content, email, marketing</td>
                  <td className="py-2">6</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CRISPE</td>
                  <td className="py-2">Nghiên cứu, phân tích dài</td>
                  <td className="py-2">6</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">RISEN</td>
                  <td className="py-2">Code, workflow, task lặp lại</td>
                  <td className="py-2">5</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">APE</td>
                  <td className="py-2">Prompt ngắn, prototype nhanh</td>
                  <td className="py-2">3</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>Áp dụng APE trong PrompTesseract</h2>
          <p>
            APE là framework <strong>được khuyến nghị mặc định</strong> cho người mới trong
            PrompTesseract. Bạn chỉ cần điền 3 trường (Action, Purpose, Expectation), bấm{' '}
            <strong>Tối ưu prompt</strong> là có kết quả trong vài giây.
          </p>
          <ol>
            <li>
              Vào{' '}
              <Link
                href="/?example=viết+5+caption+Facebook+cho+cà+phê&autorun=1"
                className="text-primary hover:underline"
              >
                trang chủ
              </Link>
              , chọn framework <strong>APE</strong>.
            </li>
            <li>Điền Action (động từ + đối tượng), Purpose (tại sao), Expectation (format).</li>
            <li>Bấm "Tối ưu prompt" — AI trả về kết quả có chấm điểm chất lượng 5 chiều.</li>
            <li>Nếu muốn nâng cấp, chuyển sang CO-STAR hoặc CRISPE để có chiều sâu hơn.</li>
          </ol>

          <h2>FAQ — Câu hỏi thường gặp</h2>

          <h3>APE có thay thế được CO-STAR không?</h3>
          <p>
            Không hoàn toàn. APE phù hợp với <strong>prompt ngắn (dưới 200 từ output)</strong>.
            Với task dài, CO-STAR vẫn vượt trội vì có Audience, Tone, Style tách riêng.
          </p>

          <h3>Có cần khai báo Audience trong APE không?</h3>
          <p>
            Không bắt buộc — nhưng nên đưa vào <strong>Purpose</strong>. Ví dụ: thay vì viết
            Purpose riêng, bạn có thể viết "Caption cho dân văn phòng 25-35 tuổi, thích cà phê
            đen". Audience "ẩn" trong Purpose vẫn đủ hiệu quả cho prompt ngắn.
          </p>

          <h3>APE có đủ cho người mới bắt đầu không?</h3>
          <p>
            Đủ — và thực tế là điểm khởi đầu tốt nhất. Sau khi thành thạo APE (1-2 tuần), bạn sẽ
            tự động nhận ra khi nào cần nâng cấp lên CO-STAR, CRISPE hoặc RISEN. PrompTesseract
            cũng có chế độ <strong>Auto</strong> — tự chọn framework phù hợp dựa trên prompt của
            bạn.
          </p>
        </article>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center not-prose">
          <h3 className="text-lg font-semibold">Dùng APE ngay</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Chỉ cần 3 dòng — Action, Purpose, Expectation. PrompTesseract làm phần còn lại.
          </p>
          <Link
            href="/?example=viết+5+caption+Facebook+cho+cà+phê&autorun=1"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Thử APE miễn phí →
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
