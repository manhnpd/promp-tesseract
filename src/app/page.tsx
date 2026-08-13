import type { Metadata } from 'next';
import { Header } from '@/components/landing/Header';
import { Hero } from '@/components/landing/Hero';
import { LandingFeatures, LandingHowItWorks, LandingTestimonials, LandingFooter } from '@/components/landing/LandingSections';
import { EnhanceWorkspace } from '@/components/EnhanceWorkspace';
import { StructuredData } from '@/components/seo/StructuredData';

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

// ISR: rebuild the static landing shell at most once per hour. The
// `Header` server component still issues a per-request auth check, so
// the HTML is personalised at the edge — only the static chrome
// (head metadata, hero copy, features list) gets the 1h cache.
export const revalidate = 3600;

// TODO: design + drop in a real 1200x630 OG image at /public/og/landing.png
const OG_IMAGE_PATH = '/og/landing.png';

export const metadata: Metadata = {
  title: 'PrompTesseract — Biến prompt 1 dòng thành prompt production-ready trong 5 giây',
  description:
    'Paste prompt ngắn → AI viết lại thành prompt production-ready cho ChatGPT, Claude, Gemini. 4 framework chuẩn (CO-STAR, CRISPE, RISEN, APE), đánh giá 5 chiều, miễn phí, không cần đăng nhập.',
  keywords: [
    'tối ưu prompt',
    'promp tesseract',
    'ChatGPT prompt',
    'Claude prompt',
    'Gemini prompt',
    'CO-STAR framework',
    'CRISPE framework',
    'RISEN framework',
    'APE framework',
    'prompt engineering tiếng Việt',
  ],
  alternates: {
    canonical: APP_URL,
  },
  openGraph: {
    type: 'website',
    title: 'PrompTesseract — Biến prompt 1 dòng thành prompt production-ready trong 5 giây',
    description:
      'AI-powered prompt enhancer. 4 framework chuẩn, 5 cổng thanh toán VN, Tiếng Việt first. Miễn phí, không cần đăng nhập.',
    url: APP_URL,
    siteName: 'PrompTesseract',
    locale: 'vi_VN',
    images: [
      {
        url: OG_IMAGE_PATH,
        // TODO: confirm OG image dimensions once designed (recommended 1200x630)
        width: 1200,
        height: 630,
        alt: 'PrompTesseract — AI prompt optimizer',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PrompTesseract — Prompt production-ready trong 5 giây',
    description:
      'AI viết lại prompt của bạn theo CO-STAR, CRISPE, RISEN, APE. 2,000+ marketer/dev Việt tin dùng.',
    images: [OG_IMAGE_PATH],
  },
};

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{ example?: string; autorun?: string; onboard?: string; template?: string }>;
}) {
  return (
    <>
      <StructuredData />
      <Header />
      <main>
        <Hero />

        <HomeWorkspace searchParams={searchParams} />

        <LandingFeatures />
        <LandingHowItWorks />
        <LandingTestimonials />
      </main>
      <LandingFooter />
    </>
  );
}

async function HomeWorkspace({
  searchParams,
}: {
  searchParams: Promise<{ example?: string; autorun?: string; onboard?: string; template?: string }>;
}) {
  const params = await searchParams;
  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <EnhanceWorkspace
        defaultExample={params.example}
        autorun={params.autorun === '1'}
        onboard={params.onboard === '1'}
      />
    </section>
  );
}