import { ImageResponse } from 'next/og';

/**
 * Static OG image for the home page (1200x630). Picked up automatically by
 * Next.js when the metadata declares `openGraph.images` without an explicit
 * url — see `src/app/page.tsx` `OG_IMAGE_PATH`. Static content keeps the
 * response cacheable at the edge with no DB lookup.
 */
export const runtime = 'nodejs';
export const alt = 'PrompTesseract — AI prompt optimizer for Claude, ChatGPT, Gemini';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 86400;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          background:
            'linear-gradient(135deg, #7c3aed 0%, #a855f7 50%, #ec4899 100%)',
          color: 'white',
          padding: '60px 80px',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Decorative glow */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(circle at 20% 25%, rgba(255,255,255,0.35) 0%, transparent 35%), radial-gradient(circle at 80% 75%, rgba(0,0,0,0.3) 0%, transparent 40%)',
            display: 'flex',
          }}
        />

        {/* Brand badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 28, fontWeight: 600 }}>
          <span
            style={{
              display: 'flex',
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'rgba(255,255,255,0.25)',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 22,
            }}
          >
            ✨
          </span>
          PrompTesseract
        </div>

        {/* Main headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: 80,
            flex: 1,
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              fontSize: 18,
              opacity: 0.85,
              textTransform: 'uppercase',
              letterSpacing: 2,
              fontWeight: 600,
              marginBottom: 16,
            }}
          >
            AI prompt optimizer · CO-STAR · CRISPE · RISEN · APE
          </div>
          <div
            style={{
              fontSize: 72,
              fontWeight: 700,
              lineHeight: 1.1,
              textShadow: '0 2px 8px rgba(0,0,0,0.25)',
              maxWidth: 1040,
            }}
          >
            Biến prompt 1 dòng thành prompt production-ready
          </div>
          <div
            style={{
              fontSize: 30,
              fontWeight: 500,
              marginTop: 24,
              opacity: 0.95,
              maxWidth: 980,
            }}
          >
            Cho Claude, ChatGPT, Gemini · Hỗ trợ Tiếng Việt + English
          </div>
        </div>

        {/* Footer row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: 60,
            fontSize: 24,
            opacity: 0.9,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
            promp-tesseract.app
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(255,255,255,0.2)',
              padding: '8px 16px',
              borderRadius: 999,
              fontWeight: 700,
            }}
          >
            ⭐ 5-dimension quality scoring
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
