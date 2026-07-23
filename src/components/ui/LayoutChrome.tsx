'use client';

import dynamic from 'next/dynamic';

/**
 * Lazy-loaded layout chrome — these components ship in their own chunks
 * and only mount after hydration. Originally they were evaluated as
 * part of the root layout's bundle, which inflated First Load JS by
 * ~30 kB on every page.
 */
const noLoading = () => null;

const FeedbackWidget = dynamic(
  () => import('@/components/feedback/FeedbackWidget').then((m) => ({ default: m.FeedbackWidget })),
  { ssr: false, loading: noLoading },
);

const CookieConsent = dynamic(
  () => import('@/components/ui/CookieConsent').then((m) => ({ default: m.CookieConsent })),
  { ssr: false, loading: noLoading },
);

const CommandPalette = dynamic(
  () => import('@/components/ui/CommandPalette').then((m) => ({ default: m.CommandPalette })),
  { ssr: false, loading: noLoading },
);

const ShortcutsHelp = dynamic(
  () => import('@/components/ui/ShortcutsHelp').then((m) => ({ default: m.ShortcutsHelp })),
  { ssr: false, loading: noLoading },
);

const ServiceWorkerRegistrar = dynamic(
  () => import('@/components/pwa/ServiceWorkerRegistrar').then((m) => ({
    default: m.ServiceWorkerRegistrar,
  })),
  { ssr: false, loading: noLoading },
);

const QuotaExhaustedBanner = dynamic(
  () => import('@/components/billing/QuotaExhaustedBanner').then((m) => ({
    default: m.QuotaExhaustedBanner,
  })),
  { ssr: false, loading: noLoading },
);

const PaymentFailedBanner = dynamic(
  () => import('@/components/billing/PaymentFailedBanner').then((m) => ({
    default: m.PaymentFailedBanner,
  })),
  { ssr: false, loading: noLoading },
);

export function LayoutChrome() {
  return (
    <>
      <ServiceWorkerRegistrar />
      <PaymentFailedBanner />
      <QuotaExhaustedBanner />
      <CookieConsent />
      <CommandPalette />
      <ShortcutsHelp />
      <FeedbackWidget />
    </>
  );
}
