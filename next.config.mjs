import bundleAnalyzer from '@next/bundle-analyzer';

const withBundleAnalyzer = bundleAnalyzer({
  enabled: globalThis.process?.env.ANALYZE === 'true',
});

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

export default withBundleAnalyzer(nextConfig);
