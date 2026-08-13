'use client';

import dynamic from 'next/dynamic';

/**
 * Below-the-fold landing content. These static-ish sections are imported
 * eagerly from the home page, but they each pull in their own lucide-react
 * icons + useT() + 60+ lines of JSX. Lazy-loading them keeps the Home
 * route's "above the fold" chunk (Hero + EnhanceWorkspace) small and
 * prioritises first paint of the editor.
 */
const noLoading = () => null;

const Features = dynamic(
  () => import('@/components/landing/Features').then((m) => ({ default: m.Features })),
  { ssr: false, loading: noLoading },
);

const HowItWorks = dynamic(
  () => import('@/components/landing/HowItWorks').then((m) => ({ default: m.HowItWorks })),
  { ssr: false, loading: noLoading },
);

const Testimonials = dynamic(
  () => import('@/components/landing/Testimonials').then((m) => ({ default: m.Testimonials })),
  { ssr: false, loading: noLoading },
);

const Footer = dynamic(
  () => import('@/components/landing/Footer').then((m) => ({ default: m.Footer })),
  { ssr: false, loading: noLoading },
);

export function LandingFeatures() {
  return <Features />;
}

export function LandingHowItWorks() {
  return <HowItWorks />;
}

export function LandingTestimonials() {
  return <Testimonials />;
}

export function LandingFooter() {
  return <Footer />;
}

