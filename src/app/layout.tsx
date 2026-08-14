import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ToastProvider } from '@/components/ui/Toast';
import { LayoutChrome } from '@/components/ui/LayoutChrome';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: {
    default: 'PrompTesseract — Tối ưu prompt AI trong 1 click',
    template: '%s | PrompTesseract',
  },
  description:
    'Paste prompt ngắn → AI viết lại thành prompt production-ready cho ChatGPT, Claude, Gemini. Miễn phí, không cần đăng nhập.',
  keywords: [
    'tối ưu prompt',
    'promp tesseract',
    'ChatGPT prompt',
    'Claude prompt',
    'CO-STAR framework',
    'prompt engineering',
  ],
  authors: [{ name: 'PrompTesseract' }],
  openGraph: {
    type: 'website',
    title: 'PrompTesseract — Biến prompt sơ sài thành prompt xuất sắc',
    description:
      'AI-powered prompt enhancer. Hỗ trợ CO-STAR, CRISPE, RISEN. Miễn phí, Việt + Anh.',
    url: APP_URL,
    siteName: 'PrompTesseract',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PrompTesseract',
    description: 'Biến prompt ngắn thành prompt xuất sắc — miễn phí.',
  },
  robots: { index: true, follow: true },
};

const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-body',
  display: 'swap',
});
const fraunces = Fraunces({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-display',
  display: 'swap',
  axes: ['opsz', 'SOFT'],
});
const jbm = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Read the per-request CSP nonce forwarded from proxy.ts via the
  // x-nonce request header. Async in Next.js 15+. Forwarded to the
  // inline theme init script so the strict production CSP doesn't
  // block it as an untrusted inline script.
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${inter.variable} ${fraunces.variable} ${jbm.variable}`}
    >
      <head>
        <link rel="manifest" href="/manifest.webmanifest" />
        <meta name="theme-color" content="#7c3aed" />
        {/* Phase B (theme persistence): inline script that reads the
            saved theme from localStorage and applies the `dark` class
            to <html> BEFORE React hydrates. Without this, the user's
            explicit "light" choice gets clobbered on every navigation
            because the ThemeToggle's useEffect re-evaluates `system`
            and the OS preference wins. The script must remain tiny +
            sync (no defer/async) and never throw — a failure here
            would break the page render.

            The script carries the per-request CSP nonce from
            proxy.ts (forwarded as `x-nonce`). Production CSP uses
            `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'` —
            without the nonce the browser blocks the script (visible
            as `Refused to execute inline script because it violates
            the following Content Security Policy directive` in
            DevTools console) and the dark class never gets set, so
            the theme appears stuck on system preference. */}
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('theme');var d=t==='dark'||(t!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        {/* Ambient gradient backdrop — fixed behind all content so glass
            surfaces have something colorful to refract. Decorative only. */}
        <div aria-hidden="true" className="fixed inset-0 -z-10 overflow-hidden">
          <div className="glass-blob glass-blob-purple" />
          <div className="glass-blob glass-blob-amber" />
          <div className="glass-blob glass-blob-pink" />
          <div className="glass-blob glass-blob-cyan" />
        </div>

        {/* Floating particles — small drifting dots for ambient motion.
            Generated once with stable positions to avoid SSR hydration
            mismatches. Decorative only. */}
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
          {[
            { left: '12%', size: 4, dur: 22, delay: 0 },
            { left: '34%', size: 6, dur: 28, delay: 4 },
            { left: '58%', size: 3, dur: 18, delay: 2 },
            { left: '76%', size: 5, dur: 24, delay: 7 },
            { left: '88%', size: 4, dur: 20, delay: 1 },
            { left: '22%', size: 5, dur: 26, delay: 9 },
            { left: '46%', size: 3, dur: 19, delay: 5 },
            { left: '68%', size: 6, dur: 23, delay: 3 },
          ].map((p, i) => (
            <span
              key={i}
              className="particle"
              style={{
                left: p.left,
                bottom: `-${p.size}px`,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animationDuration: `${p.dur}s`,
                animationDelay: `${p.delay}s`,
              }}
            />
          ))}
        </div>
        <ToastProvider>
          {children}
          <LayoutChrome />
        </ToastProvider>
      </body>
    </html>
  );
}
