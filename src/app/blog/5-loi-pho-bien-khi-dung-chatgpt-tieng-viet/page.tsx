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

export default async function LoiPhoBienPage({ params }: { params: Promise<{ slug: string }> }) {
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
            Nếu bạn đang dùng ChatGPT hằng ngày nhưng cảm thấy <em>"AI trả lời cũng được được,
            nhưng không đúng ý mình lắm"</em>, thì rất có thể bạn đang mắc một (hoặc nhiều) trong
            những lỗi dưới đây. Đây là 5 lỗi phổ biến nhất mà người Việt hay gặp khi viết prompt
            cho ChatGPT — và cách sửa từng lỗi một.
          </p>

          <h2>Lỗi 1: Prompt quá chung chung ("prompt gõ đại")</h2>
          <p>
            Đây là lỗi <strong>phổ biến nhất</strong>. Bạn gõ một câu mơ hồ như "viết bài giúp
            tôi" hoặc "phân tích giúp tôi", rồi mong AI hiểu ý. AI không đoán được ý bạn — nó chỉ
            dùng thông tin bạn cung cấp.
          </p>
          <p>
            <strong>Ví dụ lỗi</strong>:
          </p>
          <pre>
            <code>{`Viết content marketing cho tôi.`}</code>
          </pre>
          <p>
            <strong>Vấn đề</strong>: Content cho kênh nào? Cho ai đọc? Dài bao nhiêu? Giọng văn
            thế nào? AI không biết — nên nó ra một bài "generic" chẳng dùng được vào việc gì.
          </p>
          <p>
            <strong>Cách sửa</strong>: Thêm 4 yếu tố — <em>đối tượng</em>, <em>mục tiêu</em>,
            <em> định dạng</em>, <em>giọng văn</em>. Áp dụng nhanh framework{' '}
            <Link
              href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              APE
            </Link>{' '}
            (Action - Purpose - Expectation) hoặc{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            cho task phức tạp hơn.
          </p>
          <pre>
            <code>{`ACTION: Viết 1 bài Facebook 150-200 từ quảng cáo cà phê hữu cơ.
PURPOSE: Đăng fanpage 7h sáng, nhắm dân văn phòng 25-35 tuổi.
EXPECTATION: Giọng Gen Z Việt, có 1 emoji, kết thúc bằng câu hỏi mở.`}</code>
          </pre>

          <h2>Lỗi 2: Không cung cấp đủ context ("AI ơi, làm hộ tôi")</h2>
          <p>
            Nhiều bạn nghĩ AI "biết hết" nên không cần giải thích. Thực tế, AI biết rất nhiều
            thứ <strong>chung</strong>, nhưng <strong>không biết gì về bạn</strong> — bạn là ai,
            đang làm gì, vì sao cần kết quả này.
          </p>
          <p>
            <strong>Ví dụ lỗi</strong>:
          </p>
          <pre>
            <code>{`Viết email xin việc.`}</code>
          </pre>
          <p>
            <strong>Vấn đề</strong>: Xin việc ở đâu? Vị trí gì? Kinh nghiệm ra sao? Bạn muốn giọng
            trang trọng hay thân mật? Email gửi cho HR hay gửi cho CEO?
          </p>
          <p>
            <strong>Cách sửa</strong>: Dành 30 giây khai báo <strong>Context</strong>. Nếu dùng
            framework, hãy đưa context vào thành phần{' '}
            <Link
              href="/blog/crispe-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              Insight
            </Link>{' '}
            hoặc{' '}
            <Link
              href="/blog/risen-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              Instructions
            </Link>
            .
          </p>
          <pre>
            <code>{`CONTEXT: Tôi vừa tốt nghiệp ĐH Bách Khoa, ngành CNTT, có 1 năm intern tại
FPT. Ứng tuyển vị trí Backend Developer tại VNG, đã qua vòng phỏng vấn technical,
giờ gửi email cảm ơn và xác nhận lại lịch phỏng vấn final.

AUDIENCE: HR Manager tại VNG — người đã email mời tôi phỏng vấn.

STYLE: Trang trọng, không quá dài, thể hiện sự chuyên nghiệp nhưng vẫn có cá tính.`}</code>
          </pre>

          <h2>Lỗi 3: Yêu cầu mơ hồ, output không đo được ("viết hay, viết tốt")</h2>
          <p>
            "Viết hay", "viết cuốn hút", "phân tích sâu" — tất cả đều là <strong>tính từ mơ
            hồ</strong>. AI không biết "hay" theo nghĩa nào, vì mỗi người một khái niệm khác nhau.
          </p>
          <p>
            <strong>Ví dụ lỗi</strong>:
          </p>
          <pre>
            <code>{`Viết caption Instagram thật cuốn hút giúp tôi.`}</code>
          </pre>
          <p>
            <strong>Vấn đề</strong>: "Cuốn hút" theo ai? Gen Z? Dân marketing? Người đọc sách? AI
            phải đoán — và nó sẽ ra caption "an toàn", không cuốn ai cả.
          </p>
          <p>
            <strong>Cách sửa</strong>: Thay "hay" bằng <strong>tiêu chí đo được</strong>:
          </p>
          <ul>
            <li>
              <em>"Caption 15-20 từ, có 1 emoji, dùng 1 từ tiếng Anh (ví dụ 'main character'),
              kết thúc bằng câu hỏi."</em>
            </li>
            <li>
              <em>"Bài đăng có 1 con số cụ thể (ví dụ 'tăng 40% doanh thu'), 1 câu chuyện ngắn
              1-2 dòng, 1 call-to-action."</em>
            </li>
            <li>
              <em>"Email mở đầu bằng 1 câu hỏi rhetorical, body tối đa 3 đoạn văn, CTA là 1 nút
              duy nhất."</em>
            </li>
          </ul>
          <p>
            Quy tắc: <strong>có thể đo được = có thể làm được</strong>. Nếu bạn không thể kiểm
            tra kết quả "đúng" hay "sai", AI cũng không thể ra kết quả đúng.
          </p>

          <h2>Lỗi 4: Không chỉ định định dạng output ("trả lời tự do")</h2>
          <p>
            Đây là lỗi khiến output dài lê thê, khó copy-paste, khó đưa vào báo cáo. Bạn muốn 1
            bảng nhưng AI trả về 1 đoạn văn. Bạn muốn 5 phương án nhưng AI chỉ cho 1.
          </p>
          <p>
            <strong>Ví dụ lỗi</strong>:
          </p>
          <pre>
            <code>{`So sánh ChatGPT, Claude và Gemini giúp tôi.`}</code>
          </pre>
          <p>
            <strong>Cách sửa</strong>: Chỉ định <strong>format</strong> rõ ràng trong Expectation /
            Response:
          </p>
          <pre>
            <code>{`RESPONSE: Bảng markdown 3 cột (Tính năng | ChatGPT | Claude | Gemini),
5 dòng (Tốc độ, Giá, Tiếng Việt, Coding, Sáng tạo). Mỗi ô tối đa 10 từ.
Sau bảng, thêm 1 đoạn văn 50 từ tóm tắt khuyến nghị cho người Việt.`}</code>
          </pre>
          <p>
            Format cụ thể giúp bạn <strong>tiết kiệm 5-10 phút</strong> format lại sau khi có
            kết quả.
          </p>

          <h2>Lỗi 5: Trộn lẫn ngôn ngữ tiếng Việt và tiếng Anh không nhất quán</h2>
          <p>
            Đây là lỗi <strong>đặc thù của người Việt</strong> — chúng ta thường trộn tiếng Anh
            vào prompt một cách tự nhiên, nhưng AI có thể hiểu nhầm ý.
          </p>
          <p>
            <strong>Ví dụ lỗi</strong>:
          </p>
          <pre>
            <code>{`Viết cho tôi một bài post về AI trend 2026, focus vào generative AI,
target là SME Việt Nam, tone casual nhưng professional, có keyword SEO.`}</code>
          </pre>
          <p>
            <strong>Vấn đề</strong>: AI phải đoán "AI trend" nghĩa là gì, "SME" là gì, "casual
            professional" là tone nào. Đôi khi AI trả lời hoàn toàn bằng tiếng Anh vì nó thấy
            prompt toàn keyword tiếng Anh.
          </p>
          <p>
            <strong>Cách sửa</strong>: Có 2 hướng — chọn 1 ngôn ngữ chính, hoặc khai báo rõ
            cách trộn:
          </p>
          <ul>
            <li>
              <strong>Hướng 1 — Việt hoàn toàn</strong>: Viết lại bằng tiếng Việt, dùng từ Việt
              tương đương: "xu hướng AI 2026", "doanh nghiệp vừa và nhỏ", "giọng thân mật
              chuyên nghiệp". Kết quả: AI trả lời tiếng Việt 100%.
            </li>
            <li>
              <strong>Hướng 2 — Trộn có kiểm soát</strong>: Khai báo rõ: "Viết bằng tiếng Việt.
              Chỉ giữ các thuật ngữ tiếng Anh khi không có từ tiếng Việt tương đương (ví dụ:
              'generative AI', 'machine learning', 'fine-tuning')."
            </li>
          </ul>
          <p>
            PrompTesseract có tùy chọn <strong>Language: 'vi' / 'en'</strong> — chọn 1 lần, áp
            dụng cho toàn bộ prompt và output.
          </p>

          <h2>Lỗi bonus: Không "refine" sau khi có kết quả đầu tiên</h2>
          <p>
            Đây không phải lỗi viết prompt, mà là lỗi <strong>quy trình</strong>: 80% người dùng
            nhận kết quả đầu tiên từ AI rồi… copy-paste, không tinh chỉnh. Trong khi output tốt
            nhất thường đến ở <strong>lần lặp thứ 2-3</strong>.
          </p>
          <p>
            <strong>Cách sửa</strong>: Dành thêm 30 giây để refine:
          </p>
          <ol>
            <li>
              <em>"Viết lại câu mở đầu, hấp dẫn hơn."</em>
            </li>
            <li>
              <em>"Rút gọn đoạn 2 xuống còn 2 dòng."</em>
            </li>
            <li>
              <em>"Thêm 1 ví dụ cụ thể cho luận điểm 3."</em>
            </li>
          </ol>
          <p>
            PrompTesseract có nút <strong>Refine</strong> — bạn chỉ cần chọn vùng cần sửa và gõ
            yêu cầu, AI sẽ giữ nguyên phần còn lại.
          </p>

          <h2>Tổng kết: 5 lỗi + 1 lỗi bonus</h2>
          <div className="not-prose my-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="py-2 text-left">Lỗi</th>
                  <th className="py-2 text-left">Triệu chứng</th>
                  <th className="py-2 text-left">Cách sửa nhanh</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">1. Prompt chung chung</td>
                  <td className="py-2">AI ra câu trả lời generic</td>
                  <td className="py-2">Thêm đối tượng + mục tiêu + format</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">2. Thiếu context</td>
                  <td className="py-2">AI không hiểu use case của bạn</td>
                  <td className="py-2">Khai báo bạn là ai, đang làm gì</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">3. Tiêu chí mơ hồ</td>
                  <td className="py-2">"Hay" / "tốt" / "cuốn hút"</td>
                  <td className="py-2">Dùng tiêu chí đo được (số từ, format, ví dụ)</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">4. Không chỉ định format</td>
                  <td className="py-2">Output dài lê thê, khó dùng</td>
                  <td className="py-2">Chỉ định bảng / list / số dòng</td>
                </tr>
                <tr className="border-b border-border/40">
                  <td className="py-2 font-medium">5. Trộn Việt-Anh lộn xộn</td>
                  <td className="py-2">AI trả lời sai ngôn ngữ</td>
                  <td className="py-2">Chọn 1 ngôn ngữ chính, khai báo rõ</td>
                </tr>
                <tr>
                  <td className="py-2 font-medium">Bonus. Không refine</td>
                  <td className="py-2">Dùng output "đầu tiên"</td>
                  <td className="py-2">Lặp 2-3 lần, dùng nút Refine</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h2>Áp dụng framework để tránh 5 lỗi trên</h2>
          <p>
            Thay vì nhớ 5 lỗi, bạn có thể dùng framework để <strong>tránh lỗi từ đầu</strong>:
          </p>
          <ul>
            <li>
              <strong>
                <Link
                  href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
                  className="text-primary hover:underline"
                >
                  APE
                </Link>
              </strong>{' '}
              — 3 thành phần, dùng cho prompt ngắn.
            </li>
            <li>
              <strong>
                <Link
                  href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
                  className="text-primary hover:underline"
                >
                  CO-STAR
                </Link>
              </strong>{' '}
              — 6 thành phần, dùng cho content marketing và email.
            </li>
            <li>
              <strong>
                <Link
                  href="/blog/crispe-framework-huong-dan-cho-nguoi-moi"
                  className="text-primary hover:underline"
                >
                  CRISPE
                </Link>
              </strong>{' '}
              — có Insight + Experiment, dùng cho nghiên cứu và phân tích.
            </li>
            <li>
              <strong>
                <Link
                  href="/blog/risen-framework-huong-dan-cho-nguoi-moi"
                  className="text-primary hover:underline"
                >
                  RISEN
                </Link>
              </strong>{' '}
              — có Steps + Narrowing, dùng cho code và workflow.
            </li>
          </ul>
          <p>
            PrompTesseract áp dụng sẵn các framework này — bạn chỉ cần điền form, hệ thống tự
            đảm bảo bạn không bỏ sót thành phần quan trọng.
          </p>

          <h2>FAQ — Câu hỏi thường gặp</h2>

          <h3>Lỗi nào phổ biến nhất với người mới?</h3>
          <p>
            Lỗi 1 (prompt chung chung) và Lỗi 5 (trộn ngôn ngữ). Hai lỗi này chiếm khoảng 60%
            các prompt "không như ý" mà người Việt gặp phải.
          </p>

          <h3>Có cần học hết 4 framework không?</h3>
          <p>
            Không cần. Bắt đầu với{' '}
            <Link
              href="/blog/ape-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              APE
            </Link>{' '}
            (đơn giản nhất), rồi nâng cấp lên{' '}
            <Link
              href="/blog/co-star-framework-huong-dan-cho-nguoi-moi"
              className="text-primary hover:underline"
            >
              CO-STAR
            </Link>{' '}
            khi cần. Chỉ cần 1-2 framework là đủ cho 90% use case.
          </p>

          <h3>AI trả lời tiếng Việt bị "tây" quá thì sửa thế nào?</h3>
          <p>
            Thêm vào prompt: <em>"Viết bằng tiếng Việt tự nhiên, giọng người Việt. Tránh dịch
            word-by-word từ tiếng Anh. Các thuật ngữ kỹ thuật giữ nguyên tiếng Anh nhưng phần
            giải thích phải bằng tiếng Việt."</em> Hoặc dùng chế độ <strong>Language: 'vi'</strong> trong PrompTesseract.
          </p>
        </article>

        <div className="mt-12 rounded-lg border border-primary/20 bg-primary/5 p-6 text-center not-prose">
          <h3 className="text-lg font-semibold">Sửa 5 lỗi trên chỉ trong 1 phút</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            PrompTesseract tự áp dụng framework chuẩn — bạn chỉ cần điền form, không cần nhớ cấu trúc.
          </p>
          <Link
            href="/?example=viết+5+caption+Facebook+cho+cà+phê&autorun=1"
            className="mt-4 inline-flex h-10 items-center rounded-lg bg-primary px-6 text-sm font-medium text-primary-foreground"
          >
            Thử miễn phí →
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
