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

export default async function CrispePostPage({ params }: { params: Promise<{ slug: string }> }) {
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
            Nếu bạn đã đọc bài{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR framework
            </Link>{' '}
            và cảm thấy nó vẫn chưa đủ "depth" cho các task nghiên cứu, phân tích hay viết kỹ thuật,
            thì CRISPE chính là framework bạn cần. Đây là một trong những framework có cấu trúc
            dày dặn nhất hiện nay — và là lý do nhiều researcher chọn nó thay vì CO-STAR.
          </p>

          <h2>CRISPE là gì?</h2>
          <p>
            CRISPE là viết tắt của <strong>6 thành phần</strong>, tương tự CO-STAR nhưng có thêm 2
            thành phần chuyên sâu hơn (Personality và Experiment). Framework này được thiết kế cho
            các task đòi hỏi <strong>chiều sâu, ví dụ minh họa, và khả năng lặp lại nhiều vòng</strong>{' '}
            — đặc biệt là nghiên cứu, phân tích dữ liệu, viết báo cáo kỹ thuật, và content dài.
          </p>
          <p>Các chữ cái trong CRISPE:</p>
          <ul>
            <li>
              <strong>CR</strong> — <em>Capacity and Role</em> (Vai trò / Năng lực)
            </li>
            <li>
              <strong>I</strong> — <em>Insight</em> (Thông tin nền / Bối cảnh nội bộ)
            </li>
            <li>
              <strong>S</strong> — <em>Statement</em> (Tuyên bố mục tiêu)
            </li>
            <li>
              <strong>P</strong> — <em>Personality</em> (Tính cách / Phong cách nhân vật)
            </li>
            <li>
              <strong>E</strong> — <em>Experiment</em> (Cách thử nghiệm / Ví dụ minh họa)
            </li>
          </ul>

          <h2>Khác CO-STAR ở điểm nào?</h2>
          <p>
            CO-STAR có 6 thành phần "ngang hàng" (Context, Objective, Style, Tone, Audience,
            Response). CRISPE có 6 thành phần nhưng chia theo trục khác: <strong>ai đang làm →
            biết gì → cần làm gì → như thế nào → ví dụ ra sao</strong>. Cụ thể:
          </p>
          <ul>
            <li>
              <strong>CR (Capacity/Role)</strong> — tương đương Style + Tone + Audience của CO-STAR,
              gộp lại thành một mô tả nhân vật hoàn chỉnh.
            </li>
            <li>
              <strong>I (Insight)</strong> — thông tin nội bộ (data, fact, assumption) mà AI cần biết
              để ra quyết định. CO-STAR không có thành phần này rõ ràng.
            </li>
            <li>
              <strong>S (Statement)</strong> — tương đương Objective, nhưng thường viết dưới dạng một
              "đề bài" rõ ràng.
            </li>
            <li>
              <strong>P (Personality)</strong> — chỉ định cụ thể "tính cách" của người viết, ví dụ
              "cẩn trọng như auditor", "thẳng thắn như CEO".
            </li>
            <li>
              <strong>E (Experiment)</strong> — yêu cầu AI <strong>đưa ra ví dụ, thử nghiệm, hoặc
              trường hợp mẫu</strong>. CO-STAR không bắt buộc điều này.
            </li>
          </ul>

          <h2>Khi nào dùng CRISPE thay vì CO-STAR?</h2>
          <p>Bạn nên ưu tiên CRISPE khi task của bạn rơi vào một trong các trường hợp sau:</p>
          <ol>
            <li>
              <strong>Nghiên cứu và phân tích</strong> — viết literature review, phân tích đối thủ,
              market research, đánh giá chính sách.
            </li>
            <li>
              <strong>Viết kỹ thuật dài</strong> — tài liệu API, whitepaper, báo cáo kỹ thuật cho
              khách hàng B2B.
            </li>
            <li>
              <strong>Cần AI đưa ra ví dụ cụ thể</strong> — thay vì chỉ lý thuyết, bạn muốn 3 case
              study thực tế để minh họa.
            </li>
            <li>
              <strong>Task có nhiều ràng buộc</strong> — bạn có sẵn dữ liệu nội bộ (data, fact),
              muốn AI dùng chứ không phải tự bịa.
            </li>
          </ol>
          <p>
            Ngược lại, với các task ngắn (caption, email ngắn, ý tưởng nhanh),{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            hoặc{' '}
            <Link
              href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              APE
            </Link>{' '}
            sẽ gọn hơn.
          </p>

          <h2>Giải thích từng thành phần</h2>

          <h3>CR — Capacity and Role (Vai trò và Năng lực)</h3>
          <p>
            Khai báo <strong>AI đóng vai ai, có năng lực gì</strong>. Khác CO-STAR ở chỗ bạn
            thường chỉ định thêm background cụ thể: "bạn là data analyst 8 năm kinh nghiệm ở
            ngân hàng, đã từng viết 20+ báo cáo rủi ro tín dụng".
          </p>

          <h3>I — Insight (Thông tin nền)</h3>
          <p>
            Đây là "context nội bộ" — data, fact, assumption, hoặc ràng buộc mà AI <strong>bắt buộc
            phải dùng</strong>. Ví dụ: "Insight: Theo báo cáo Q1/2026 của Nielsen, thị trường FMCG
            Việt Nam tăng trưởng 8.4%, riêng ngành đồ uống tăng 12%".
          </p>

          <h3>S — Statement (Tuyên bố mục tiêu)</h3>
          <p>
            Viết dưới dạng <strong>một "đề bài" rõ ràng</strong>, có thể dùng luôn trong báo cáo.
            Ví dụ: "Statement: Phân tích 3 nguyên nhân chính khiến doanh thu ngành đồ uống tăng
            nhanh hơn FMCG tổng, đưa ra dự báo Q2/2026".
          </p>

          <h3>P — Personality (Tính cách)</h3>
          <p>
            Tính cách của người viết / người đọc: "thận trọng, dẫn chứng chắc tay, không phóng
            đại". Đây là thành phần giúp AI ra giọng văn <strong>đồng nhất</strong> xuyên suốt bài
            dài.
          </p>

          <h3>E — Experiment (Thử nghiệm / Ví dụ)</h3>
          <p>
            Yêu cầu AI cung cấp <strong>ví dụ minh họa cụ thể</strong>: case study, mock-up,
            scenario, hoặc dữ liệu mẫu. Đây là phần "nặng ký" nhất của CRISPE — chính là thứ
            CO-STAR thiếu.
          </p>

          <h2>Ví dụ thực tế: Prompt "phân tích thị trường"</h2>
          <p>
            <strong>Trước</strong> (prompt tự do — kết quả chung chung):
          </p>
          <pre>
            <code>{`Phân tích thị trường đồ uống Việt Nam 2026 giúp tôi.`}</code>
          </pre>
          <p>
            <strong>Sau</strong> (dùng CRISPE — kết quả có chiều sâu):
          </p>
          <pre>
            <code>{`CAPACITY AND ROLE: Bạn là chuyên gia phân tích thị trường FMCG Việt Nam,
đã có 10 năm kinh nghiệm làm việc với Nielsen và Kantar.

INSIGHT:
- Báo cáo Q1/2026 của Nielsen: thị trường FMCG Việt Nam tăng trưởng 8.4% YoY.
- Ngành đồ uống tăng 12% — cao hơn trung bình ngành.
- 3 thương hiệu dẫn đầu: Trà C2, Sting, Number1.
- Xu hướng: tăng trưởng mạnh ở nhóm nước uống có lợi cho sức khỏe (trà xanh không đường,
  nước bổ sung vitamin).

STATEMENT: Phân tích 3 nguyên nhân chính khiến ngành đồ uống tăng trưởng vượt trội FMCG
tổng, đưa ra dự báo cho Q2/2026, đề xuất 2 chiến lược cho thương hiệu mới gia nhập thị
trường.

PERSONALITY: Phân tích thận trọng, có dẫn chứng số liệu, không phóng đại. Tránh ngôn ngữ
quảng cáo.

EXPERIMENT: Đưa ra ít nhất 2 case study thực tế (1 thành công, 1 thất bại) từ thị trường
Việt Nam 2024-2025 để minh họa.`}</code>
          </pre>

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
                  <td className="py-2">Nghiên cứu, phân tích, viết kỹ thuật</td>
                  <td className="py-2">Có Insight + Experiment, chi tiết hơn</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">RISEN</td>
                  <td className="py-2">Code, workflow, task lặp lại</td>
                  <td className="py-2">Tập trung vào "làm thế nào"</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">APE</td>
                  <td className="py-2">Prompt ngắn, prototype nhanh</td>
                  <td className="py-2">Chỉ 3 thành phần</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>Áp dụng CRISPE trong PrompTesseract</h2>
          <p>
            Trong PrompTesseract, bạn chọn framework <strong>CRISPE</strong>, điền 6 trường
            theo thứ tự CR → I → S → P → E, rồi bấm <strong>Tối ưu prompt</strong>. Hệ thống
            sẽ tự ghép thành một prompt hoàn chỉnh, sẵn sàng gửi đến Claude / GPT / Gemini.
          </p>
          <ol>
            <li>
              Vào{' '}
              <Link
                href="/?example=phân+tích+thị+trường+đồ+uống+Việt+Nam+2026&autorun=1"
                className="text-primary hover:underline"
              >
                trang chủ
              </Link>
              , chọn framework <strong>CRISPE</strong>.
            </li>
            <li>Điền Capacity/Role, Insight, Statement, Personality, Experiment.</li>
            <li>Bấm "Tối ưu prompt" — AI trả về kết quả đã qua xử lý, có chấm điểm chất lượng.</li>
            <li>Nếu cần, dùng tính năng "Refine" để yêu cầu AI thêm 1 ví dụ hoặc sửa giọng văn.</li>
          </ol>

          <h2>FAQ — Câu hỏi thường gặp</h2>

          <h3>CRISPE có khó hơn CO-STAR không?</h3>
          <p>
            Có, vì CRISPE yêu cầu bạn chuẩn bị <strong>Insight</strong> (data/fact) trước khi viết.
            Nếu bạn chưa có sẵn data, hãy dùng{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            hoặc{' '}
            <Link
              href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              APE
            </Link>{' '}
            trước.
          </p>

          <h3>Có thể bỏ qua "Experiment" không?</h3>
          <p>
            Được, nhưng mất đi ưu thế lớn nhất của CRISPE. Nếu bạn không cần ví dụ minh họa,
            dùng CO-STAR sẽ gọn hơn.
          </p>

          <h3>Insight nên viết dài bao nhiêu?</h3>
          <p>
            Tùy task — thường từ 3-10 dòng. Insight càng cụ thể (có số liệu, nguồn), kết quả AI
            càng chính xác. Tránh insight chung chung kiểu "thị trường đang phát triển".
          </p>
        </article>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center not-prose">
          <h3 className="text-lg font-semibold">Dùng CRISPE ngay</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            PrompTesseract hỗ trợ CRISPE cùng 3 framework khác — chỉ cần điền form, không cần nhớ cấu trúc.
          </p>
          <Link
            href="/?example=phân+tích+thị+trường+đồ+uống+Việt+Nam+2026&autorun=1"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Thử CRISPE miễn phí →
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
