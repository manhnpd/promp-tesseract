import type { Metadata } from 'next';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { ServiceWorkerRegistrar } from '@/components/pwa/ServiceWorkerRegistrar';
import { CookieConsent } from '@/components/ui/CookieConsent';
import { QuotaExhaustedBanner } from '@/components/billing/QuotaExhaustedBanner';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: 'Prompt Optimizer — Tối ưu prompt AI trong 1 click',
    template: '%s | Prompt Optimizer',
  },
  description:
    'Paste prompt ngắn → AI viết lại thành prompt production-ready cho ChatGPT, Claude, Gemini. Miễn phí, không cần đăng nhập.',
  keywords: [
    'tối ưu prompt',
    'prompt optimizer',
    'ChatGPT prompt',
    'Claude prompt',
    'CO-STAR framework',
    'prompt engineering',
  ],
  authors: [{ name: 'Prompt Optimizer' }],
  openGraph: {
    type: 'website',
    title: 'Prompt Optimizer — Biến prompt sơ sài thành prompt xuất sắc',
    description:
      'AI-powered prompt enhancer. Hỗ trợ CO-STAR, CRISPE, RISEN. Miễn phí, Việt + Anh.',
    url: APP_URL,
    siteName: 'Prompt Optimizer',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Prompt Optimizer',
    description: 'Biến prompt ngắn thành prompt xuất sắc — miễn phí.',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#7c3aed" />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        {/* Ambient gradient backdrop — fixed behind all content so glass
            surfaces have something colorful to refract. Decorative only. */}
        <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden">
          <div className="glass-blob glass-blob-purple" />
          <div className="glass-blob glass-blob-amber" />
          <div className="glass-blob glass-blob-pink" />
        </div>
        <ToastProvider>
          <ServiceWorkerRegistrar />
          <QuotaExhaustedBanner />
          {children}
          <CookieConsent />
        </ToastProvider>
      </body>
    </html>
  );
}
