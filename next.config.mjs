import bundleAnalyzer from '@next/bundle-analyzer';
import { withSentryConfig } from '@sentry/nextjs';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: globalThis.process?.env.ANALYZE === 'true',
});

// Phase B (B1): wire Sentry source-map upload + release tracking.
// `withSentryConfig` injects the Sentry webpack plugin so production
// stack traces are deobfuscated. The plugin is a no-op when
// SENTRY_AUTH_TOKEN is missing — local builds skip upload silently.
const sentryBuildTimeOptions = {
  // Suppress tree-shaking warnings for known browser globals — Sentry
  // pulls in some node-ish helpers that Next warns about.
  silent: !globalThis.process?.env.CI,
  // Don't hide source maps from the client bundle. We need them in
  // production for Sentry to symbolicate crashes; the maps are only
  // uploaded to Sentry (not served to visitors) by default.
  hideSourceMaps: true,
  // Tag every event with the deploy commit so Sentry can group crashes
  // by release. Vercel exposes VERCEL_GIT_COMMIT_SHA; fallback to
  // "local" so dev builds still produce a valid release string.
  release: {
    name: globalThis.process?.env.VERCEL_GIT_COMMIT_SHA ?? 'local',
  },
  // Strip the Sentry SDK logs from the production server bundle unless
  // SENTRY_DEBUG is explicitly enabled — they can leak DSNs otherwise.
  disableLogger: globalThis.process?.env.NODE_ENV === 'production' && !globalThis.process?.env.SENTRY_DEBUG,
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
  // Image optimisation: serve any locally-served /public/** asset through
  // the on-demand Image Optimizer (AVIF/WebP, srcset, lazy by default).
  // External image hosts payos.com + sepay.vn are allowlisted so QR codes
  // rendered at /billing/* can use <Image> too. New external hosts must
  // also be added to the CSP `connect-src` list in `src/proxy.ts`.
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24, // 1 day — most images are static UI chrome
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'payos.com',
      },
      {
        protocol: 'https',
        hostname: '*.payos.com',
      },
      {
        protocol: 'https',
        hostname: 'sepay.vn',
      },
      {
        protocol: 'https',
        hostname: '*.sepay.vn',
      },
    ],
  },
  // Static asset cache headers. Vercel merges these with the default
  // immutable directive for /_next/static/* — these add cache control
  // for files we serve directly from /public (manifest, icons, sw.js).
  async headers() {
    return [
      {
        source: '/:path*\\.(svg|png|jpg|jpeg|webp|avif|gif|ico|woff2?)',
        locale: false,
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, stale-while-revalidate=86400',
          },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          // Service Worker must revalidate so a deploy propagates within
          // an hour, but never return 304 in a way that blocks updates.
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
        ],
      },
    ];
  },
};

export default withSentryConfig(withBundleAnalyzer(nextConfig), sentryBuildTimeOptions);
