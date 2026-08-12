import Link from 'next/link';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { EnhanceWorkspace } from '@/components/EnhanceWorkspace';
import { ArrowRight, Sparkles, Target, BookOpen, Zap, Code } from 'lucide-react';

interface TopicContent {
  title: string;
  subtitle: string;
  emoji: string;
  intro: string;
  benefits: { icon: React.ComponentType<{ className?: string }>; title: string; desc: string }[];
  examples: string[];
  keywords: string[];
}

const TOPICS: Record<string, TopicContent> = {
  marketers: {
    title: 'Tối ưu prompt cho Marketing',
    subtitle: 'Biến ý tưởng ngắn thành brief content chi tiết — cho blog, email, social.',
    emoji: '📣',
    intro:
      'Bạn làm content marketing mà chỉ có vài giây để viết prompt? Paste ý tưởng vào PrompTesseract, nhận brief chuẩn cho content writer hoặc AI chỉ trong 5 giây.',
    benefits: [
      { icon: Target, title: 'Brief rõ ràng', desc: 'Xác định đối tượng, tone, format, CTA — không cần viết lại.' },
      { icon: Sparkles, title: 'A/B testing nhanh', desc: 'Tạo nhiều phiên bản prompt để test hiệu quả.' },
      { icon: Zap, title: 'Tiết kiệm thời gian', desc: 'Giảm 70% thời gian viết prompt cho mỗi content brief.' },
    ],
    examples: [
      'viết email onboarding cho SaaS B2B',
      'tạo 5 caption Instagram về thời trang công sở',
      'plan content cho quán cà phê 30 ngày',
    ],
    keywords: ['AI content', 'content brief', 'marketing prompt', 'AI marketing Việt Nam'],
  },
  developers: {
    title: 'Tối ưu prompt cho Developer',
    subtitle: 'Refactor code, review PR, tạo test case — nhanh hơn với prompt chuẩn.',
    emoji: '🧑‍💻',
    intro:
      'Prompt tốt cho developer là prompt giúp AI hiểu được stack, code style, edge cases. PrompTesseract sinh prompt structure rõ ràng, có ví dụ, có output format.',
    benefits: [
      { icon: Code, title: 'Có format rõ ràng', desc: 'Output thành code block, markdown table, hoặc JSON spec.' },
      { icon: BookOpen, title: 'Áp dụng pattern', desc: 'Thêm chain-of-thought, few-shot để có code chính xác hơn.' },
      { icon: Zap, title: 'CI/CD friendly', desc: 'Export prompt thành Python/JS code để dùng trong script.' },
    ],
    examples: [
      'refactor function này theo SOLID',
      'viết unit test cho AuthService',
      'giải thích API này cho junior dev',
    ],
    keywords: ['AI coding', 'code review prompt', 'developer AI', 'chatGPT cho developer'],
  },
  teachers: {
    title: 'Tối ưu prompt cho Giáo viên',
    subtitle: 'Tạo giáo án, bài tập, đề thi — có hệ thống và sáng tạo hơn.',
    emoji: '🧑‍🏫',
    intro:
      'Tạo giáo án hay mất cả buổi chiều. Với prompt tối ưu, AI giúp bạn soạn bài theo Bloom taxonomy, kèm ví dụ, bài tập, rubric.',
    benefits: [
      { icon: BookOpen, title: 'Cấu trúc Bloom', desc: 'Prompt theo các mức: nhớ, hiểu, vận dụng, phân tích.' },
      { icon: Sparkles, title: 'Sáng tạo', desc: 'Gợi ý dạy học theo dự án, trò chơi, tình huống thực tế.' },
      { icon: Target, title: 'Cá nhý hóa', desc: 'Điều chỉnh theo trình độ học sinh, mục tiêu bài học.' },
    ],
    examples: [
      'soạn giáo án về Quang hợp cho lớp 6',
      'tạo 10 bài toán lớp 3 có lời văn',
      'giải thích Thuyết tương đối cho học sinh cấp 3',
    ],
    keywords: ['AI cho giáo viên', 'soạn giáo án AI', 'tạo bài tập AI', 'edtech Việt Nam'],
  },
  business: {
    title: 'Tối ưu prompt cho Doanh nghiệp',
    subtitle: 'Phân tích kinh doanh, đề xuất chiến lược — chuyên nghiệp hơn.',
    emoji: '📊',
    intro:
      'Cần phân tích kinh doanh hay đề xuất chiến lược? Với prompt có framework rõ ràng, AI phản hồi có chiều sâu, có số liệu, có khuyến nghị hành động.',
    benefits: [
      { icon: Target, title: 'Framework OKR / KPI', desc: 'Prompt có outcome đo lường được, không chung chung.' },
      { icon: BookOpen, title: 'Stakeholder-aware', desc: 'Điều chỉnh cho CEO, middle manager, hoặc khách hàng.' },
      { icon: Sparkles, title: 'Save công sức', desc: 'Từ 30 phút viết brief xuống còn 5 phút với prompt chuẩn.' },
    ],
    examples: [
      'phân tích thị trường F&B tại TP.HCM',
      'đề xuất chiến lược giữ chân khách hàng',
      'viết SOP cho quy trình onboarding',
    ],
    keywords: ['AI cho doanh nghiệp', 'phân tích kinh doanh AI', 'AI strategy Việt Nam'],
  },
  'chatgpt': {
    title: 'Tối ưu prompt cho ChatGPT',
    subtitle: 'Hướng dẫn & công cụ viết prompt chuẩn cho ChatGPT / GPT-4.',
    emoji: '🤖',
    intro:
      'ChatGPT mạnh nhưng phải có prompt tốt. App này giúp bạn viết prompt có role, context, format rõ ràng — ngay cả khi bạn mới bắt đầu.',
    benefits: [
      { icon: Sparkles, title: 'Output chất lượng', desc: 'Prompt tốt → output GPT ít sai hơn, ít ảo hơn.' },
      { icon: Target, title: 'Theo model', desc: 'Khác biệt giữa GPT-4o, GPT-4o mini, o1, o3.' },
      { icon: BookOpen, title: 'Miễn phí', desc: 'Dùng Gemini 3.5 Flash free tối ưu prompt ngay.' },
    ],
    examples: [
      'phân tích dữ liệu bán hàng Q3',
      'viết blog SEO về AI',
      'lên kế hoạch học IELTS trong 3 tháng',
    ],
    keywords: ['chatGPT prompt', 'GPT prompt optimizer', 'AI prompt engineer'],
  },
  claude: {
    title: 'Tối ưu prompt cho Claude',
    subtitle: 'Claude rất mạnh với XML tags — để AI viết prompt tận dụng điều đó.',
    emoji: '🎭',
    intro:
      'Anthropic Claude phản hồi tốt nhất với prompt có XML structure (instructions, context, examples). PrompTesseract biết điều này và áp dụng tự động.',
    benefits: [
      { icon: Sparkles, title: 'XML-aware', desc: 'Output prompt có <instructions>, <context>, <example>.' },
      { icon: Target, title: 'Dài hơn ngon hơn', desc: 'Claude xử lý 200K tokens — tận dụng cho context sâu.' },
      { icon: BookOpen, title: 'Ít hallucinate', desc: 'Prompt có guardrails giúp Claude trung thực hơn.' },
    ],
    examples: [
      'phân tích hợp đồng pháp lý',
      'review code PR 1000 dòng',
      'viết essay academic',
    ],
    keywords: ['Claude prompt', 'Anthropic Claude', 'AI XML prompt'],
  },
};

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export async function generateStaticParams() {
  return Object.keys(TOPICS).map((topic) => ({ topic }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ topic: string }>;
}) {
  const { topic } = await params;
  const t = TOPICS[topic];
  if (!t) return { title: 'Topic' };
  return {
    title: t.title,
    description: t.subtitle,
    keywords: t.keywords,
    openGraph: {
      title: t.title,
      description: t.subtitle,
      type: 'website',
      url: `${APP_URL}/for/${topic}`,
    },
    twitter: {
      card: 'summary_large_image',
      title: t.title,
      description: t.subtitle,
    },
    alternates: { canonical: `${APP_URL}/for/${topic}` },
  };
}

export default async function ForTopicPage({
  params,
}: {
  params: Promise<{ topic: string }>;
}) {
  const { topic } = await params;
  const t = TOPICS[topic];

  if (!t) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">Topic không tồn tại</h1>
          <Link href="/" className="mt-4 inline-block underline">← Về trang chủ</Link>
        </main>
        <LandingFooter />
      </>
    );
  }

  return (
    <>
      {/* Phase C (SEO): JSON-LD structured data — WebPage + FAQPage so
          Google rich snippets can render the example prompts directly in
          search results. Article schema helps long-form content rank for
          niche queries (marketers / developers / teachers). */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify([
            {
              '@context': 'https://schema.org',
              '@type': 'WebPage',
              name: t.title,
              description: t.subtitle,
              url: `${APP_URL}/for/${topic}`,
              inLanguage: 'vi',
              isPartOf: { '@type': 'WebSite', name: 'PrompTesseract', url: APP_URL },
            },
            {
              '@context': 'https://schema.org',
              '@type': 'FAQPage',
              mainEntity: t.examples.map((ex) => ({
                '@type': 'Question',
                name: ex,
                acceptedAnswer: {
                  '@type': 'Answer',
                  text: `Paste prompt "${ex}" vào PrompTesseract để nhận bản tối ưu theo framework ${t.title.replace('Tối ưu prompt cho ', '')}.`,
                },
              })),
            },
          ]),
        }}
      />
      <Header />
      <main>
        <section className="border-b border-border/40 bg-gradient-to-b from-primary/5 to-transparent">
          <div className="mx-auto max-w-4xl px-4 py-16 text-center sm:py-20">
            <span className="text-6xl">{t.emoji}</span>
            <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">
              {t.title}
            </h1>
            <p className="mt-3 text-balance text-lg text-muted-foreground">
              {t.subtitle}
            </p>
            <p className="mt-6 mx-auto max-w-2xl text-muted-foreground">{t.intro}</p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12">
          <div className="grid gap-6 sm:grid-cols-3">
            {t.benefits.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="rounded-2xl border border-border bg-card/50 p-6">
                <div className="mb-3 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-12">
          <EnhanceWorkspace defaultExample={t.examples[0]} />
        </section>

        <section className="border-t border-border/40 bg-secondary/30">
          <div className="mx-auto max-w-4xl px-4 py-12">
            <h2 className="text-2xl font-bold">Prompt mẫu cho {t.title.replace('Tối ưu prompt cho ', '')}</h2>
            <p className="mt-2 text-muted-foreground">Click để dùng thử ngay:</p>
            <div className="mt-4 grid gap-2">
              {t.examples.map((ex) => (
                <Link
                  key={ex}
                  href={`/?example=${encodeURIComponent(ex)}`}
                  className="rounded-lg border border-border bg-card p-3 text-sm hover:border-primary/40 hover:bg-card/70"
                >
                  <ArrowRight className="mr-2 inline h-3 w-3 text-primary" />
                  {ex}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-4xl px-4 py-12 text-center">
          <h2 className="text-2xl font-bold">Bắt đầu ngay — miễn phí</h2>
          <p className="mt-2 text-muted-foreground">
            Không cần đăng nhập. Tối đa 15 lần/ngày miễn phí.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex h-12 items-center rounded-lg bg-primary px-8 font-medium text-primary-foreground hover:bg-primary/90"
          >
            Tối ưu prompt ngay →
          </Link>
        </section>
      </main>
      <LandingFooter />
    </>
  );
}
