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

export default async function CoStarPostPage({ params }: { params: Promise<{ slug: string }> }) {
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
            Bạn đã bao giờ gõ một prompt dài 2-3 dòng vào ChatGPT, hy vọng nó hiểu ý mình,
            rồi nhận về một câu trả lời chung chung, không đúng ý? Đó không phải lỗi của
            AI — đó là vì <strong>prompt của bạn chưa đủ cấu trúc</strong>. Đó là lý do
            CO-STAR framework ra đời.
          </p>

          <h2>CO-STAR là gì?</h2>
          <p>
            CO-STAR là một <strong>khung viết prompt có cấu trúc</strong>, được giới thiệu bởi{' '}
            <a
              href="https://www.linkedin.com/in/sheelaleow/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary hover:underline"
            >
              Sheila Leow
            </a>{' '}
            từ Singapore vào năm 2023. Tên gọi là viết tắt của 6 thành phần, mỗi chữ cái đại
            diện cho một phần quan trọng của prompt:
          </p>
          <ul>
            <li>
              <strong>C</strong> — <em>Context</em> (Bối cảnh)
            </li>
            <li>
              <strong>O</strong> — <em>Objective</em> (Mục tiêu)
            </li>
            <li>
              <strong>S</strong> — <em>Style</em> (Phong cách)
            </li>
            <li>
              <strong>T</strong> — <em>Tone</em> (Giọng điệu)
            </li>
            <li>
              <strong>A</strong> — <em>Audience</em> (Đối tượng)
            </li>
            <li>
              <strong>R</strong> — <em>Response</em> (Định dạng phản hồi)
            </li>
          </ul>

          <h2>Tại sao CO-STAR quan trọng?</h2>
          <p>
            Khi viết prompt tự do, bạn thường quên cung cấp cho AI một số thông tin quan trọng. AI
            buộc phải <em>đoán</em> — và mỗi lần đoán, kết quả lại khác nhau. CO-STAR
            buộc bạn phải khai báo từng thành phần, biến prompt từ "gõ đại" thành một bản
            đặc tả rõ ràng.
          </p>
          <p>Một nghiên cứu nội bộ của các kỹ sư tại GovTech Singapore (đơn vị đã tạo ra CO-STAR) cho thấy:</p>
          <ul>
            <li>Prompt có cấu trúc cho ra kết quả tốt hơn 40-60% so với prompt tự do.</li>
            <li>Người mới dùng framework này có kết quả gần với chuyên gia trong lần thử đầu tiên.</li>
            <li>Cùng một prompt có thể tái sử dụng cho nhiều mô hình AI (Claude, GPT, Gemini) mà không cần sửa.</li>
          </ul>

          <h2>Giải thích từng thành phần</h2>

          <h3>C — Context (Bối cảnh)</h3>
          <p>
            Cho AI biết <strong>bạn đang ở đâu, làm gì, tại sao cần</strong>. Ví dụ: bạn là
            marketing manager cho startup fintech Việt Nam, bạn đang viết email remarketing cho
            khách đã đăng ký trial 7 ngày nhưng chưa nạp tiền.
          </p>

          <h3>O — Objective (Mục tiêu)</h3>
          <p>
            <strong>Một câu duy nhất</strong> mô tả chính xác bạn muốn gì. Tránh mơ hồ như
            "viết content hay". Thay vào đó: "viết email subject line 30-50 ký tự, tỷ lệ mở mục
            tiêu 25%+, có 1 emoji ở đầu".
          </p>

          <h3>S — Style (Phong cách)</h3>
          <p>
            AI mặc định viết rất "AI-lish". Bạn cần chỉ định phong cách: giọng báo chí, giọng
            Gen Z, giọng chuyên gia, giọng hài hước, giọng tối giản như Apple… Bạn có thể paste
            một đoạn văn mẫu rồi nói "viết theo phong cách này".
          </p>

          <h3>T — Tone (Giọng điệu)</h3>
          <p>
            Thân mật hay trang trọng? Thuyết phục hay khách quan? Hài hước hay nghiêm túc?
            Tone là <em>cảm xúc</em> bạn muốn AI truyền tải, khác với style (cách viết).
          </p>

          <h3>A — Audience (Đối tượng)</h3>
          <p>
            Cho AI biết <strong>ai sẽ đọc</strong> kết quả. Một prompt viết cho CTO doanh nghiệp
            khác rất nhiều so với viết cho sinh viên năm nhất. Mô tả audience cụ thể: trình độ,
            nỗi đau, ngôn ngữ họ dùng.
          </p>

          <h3>R — Response (Định dạng phản hồi)</h3>
          <p>
            Cho AI biết bạn muốn output ở dạng nào: danh sách đánh số, bảng markdown, JSON, đoạn
            văn 200 từ, hay 5 phương án để bạn chọn. Format cụ thể giúp AI không phải đoán.
          </p>

          <h2>Ví dụ thực tế: Prompt "viết bài marketing"</h2>
          <p>
            <strong>Trước</strong> (prompt tự do — kết quả chung chung):
          </p>
          <pre>
            <code>{`Viết cho tôi một bài đăng Facebook quảng cáo sản phẩm AI của tôi.`}</code>
          </pre>
          <p>
            <strong>Sau</strong> (dùng CO-STAR — kết quả có thể dùng được ngay):
          </p>
          <pre>
            <code>{`Bạn là copywriter cho startup AI Việt Nam.

CONTEXT: Tôi vừa ra mắt PrompTesseract, công cụ tối ưu prompt cho người Việt.
Sản phẩm khác biệt ở chỗ hỗ trợ 4 framework chuẩn (CO-STAR, CRISPE, RISEN, APE)
và giao diện tiếng Việt 100%.

OBJECTIVE: Viết 1 bài đăng Facebook 150-200 từ, mục tiêu tạo tương tác (bình luận,
chia sẻ) chứ không phải bán hàng trực tiếp. Có 1 câu hỏi mở ở cuối.

STYLE: Giọng Gen Z Việt Nam, dùng được 1 emoji, có thể dùng tiếng Anh nếu
tự nhiên (ví dụ: "AI prompt engineering", "framework").

TONE: Thân mật, hơi hài hước, không bán hàng quá lộ liễu.

AUDIENCE: Marketer và content creator Việt Nam 25-35 tuổi, đang dùng
ChatGPT hằng ngày nhưng chưa biết về prompt engineering.

RESPONSE: Bài đăng + 3 phiên bản headline để A/B test.`}</code>
          </pre>

          <h2>CO-STAR vs các framework khác</h2>
          <p>
            CO-STAR không phải là framework duy nhất. Có 4 framework phổ biến, mỗi cái phù hợp
            với một tình huống:
          </p>
          <div className="not-prose my-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 text-left">Framework</th>
                  <th className="py-2 text-left">Tốt cho</th>
                  <th className="py-2 text-left">Điểm mạnh</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CO-STAR</td>
                  <td className="py-2">Content marketing, viết bài, email</td>
                  <td className="py-2">Rõ ràng, dễ nhớ, 6 thành phần cố định</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">CRISPE</td>
                  <td className="py-2">Phân tích, nghiên cứu, viết kỹ thuật</td>
                  <td className="py-2">Chi tiết hơn CO-STAR, có ví dụ và persona</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">RISEN</td>
                  <td className="py-2">Workflow tự động, code, task lặp lại</td>
                  <td className="py-2">Tập trung vào "làm thế nào" hơn "là gì"</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">APE</td>
                  <td className="py-2">Prompt ngắn, prototype nhanh</td>
                  <td className="py-2">3 bước, dễ nhớ nhất, phù hợp người mới</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>Áp dụng CO-STAR trong PrompTesseract</h2>
          <p>
            Tất cả 4 framework trên đều có sẵn trong PrompTesseract — bạn chỉ cần chọn 1 framework,
            điền các thành phần theo hướng dẫn, rồi bấm <strong>Tối ưu prompt</strong>. Hệ thống
            tự động ghép các thành phần thành 1 prompt hoàn chỉnh, sau đó gửi đến Claude, GPT
            hoặc Gemini.
          </p>
          <p>Quy trình thực tế:</p>
          <ol>
            <li>Vào <Link href="/?example=viết+bài+blog+1500+từ+về+AI+cho+doanh+nghiệp+SME+Việt+Nam&autorun=1" className="text-primary hover:underline">trang chủ</Link>, chọn framework <strong>CO-STAR</strong>.</li>
            <li>Điền Context (bạn là ai, đang làm gì), Objective (câu mục tiêu), Style, Tone, Audience, Response.</li>
            <li>Bấm "Tối ưu prompt" — AI sẽ trả về kết quả đã qua xử lý.</li>
            <li>Bấm "Lưu" để thêm vào Dashboard cá nhân, hoặc "Chia sẻ" để đăng công khai.</li>
          </ol>

          <h2>FAQ — Câu hỏi thường gặp</h2>

          <h3>CO-STAR có phù hợp với mọi loại prompt không?</h3>
          <p>
            Không. CO-STAR tốt nhất cho các task <strong>viết lách và sáng tạo</strong>. Cho
            code, phân tích dữ liệu, hoặc task lặp lại, dùng <strong>RISEN</strong> hoặc{' '}
            <strong>APE</strong> sẽ hiệu quả hơn.
          </p>

          <h3>Có cần nhớ thuộc 6 chữ cái không?</h3>
          <p>
            Không cần. Sau 5-10 lần dùng, bạn sẽ tự động nghĩ tới các thành phần. PrompTesseract
            cũng có form điền sẵn — bạn chỉ cần điền, không cần nhớ.
          </p>

          <h3>Dùng CO-STAR với AI nào tốt nhất?</h3>
          <p>
            Cả 3 (Claude, GPT, Gemini) đều hoạt động tốt. Claude thường ra kết quả sáng tạo nhất,
            GPT nhanh nhất, Gemini tiết kiệm chi phí nhất. Thử nghiệm để tìm cái phù hợp với use case của bạn.
          </p>
        </article>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center not-prose">
          <h3 className="text-lg font-semibold">Dùng CO-STAR ngay</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            PrompTesseract áp dụng CO-STAR tự động — chỉ cần điền form và bấm nút.
          </p>
          <Link
            href="/?example=viết+bài+blog+1500+từ+về+AI+cho+doanh+nghiệp+SME+Việt+Nam&autorun=1"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Thử CO-STAR miễn phí →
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
