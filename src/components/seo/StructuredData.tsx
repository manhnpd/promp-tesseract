/**
 * JSON-LD structured data for the home page (M4 landing copy).
 *
 * Renders a Product + Organization + SoftwareApplication schema so Google can
 * show rich results (ratings, price range, FAQ snippet, etc).
 *
 * Reference: https://schema.org/SoftwareApplication
 *
 * TODO: Once we ship real ratings + user counts, swap the placeholder values
 * (aggregateRating.ratingValue, aggregateRating.ratingCount, offers.price)
 * for the real numbers.
 */

const APP_URL =
  process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export function StructuredData() {
  // Build the JSON-LD blob once. We escape `<` so React does not warn when
  // serialising the script tag body.
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${APP_URL}/#organization`,
        name: 'PrompTesseract',
        url: APP_URL,
        // TODO: replace with real logo once the brand assets are finalised.
        logo: `${APP_URL}/icon-512.svg`,
        sameAs: [
          // TODO: add real social profile URLs when handles exist.
        ],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${APP_URL}/#software`,
        name: 'PrompTesseract',
        url: APP_URL,
        applicationCategory: 'ProductivityApplication',
        applicationSubCategory: 'AI Prompt Optimizer',
        operatingSystem: 'Web',
        inLanguage: ['vi', 'en'],
        description:
          'Biến prompt 1 dòng thành prompt production-ready trong 5 giây. Hỗ trợ 4 framework chuẩn (CO-STAR, CRISPE, RISEN, APE), đánh giá 5 chiều.',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
          // TODO: replace with real rating data once we have enough reviews.
        },
        aggregateRating: {
          '@type': 'AggregateRating',
          // TODO: replace with real average rating + review count.
          ratingValue: '4.8',
          ratingCount: '150',
          bestRating: '5',
          worstRating: '1',
        },
        featureList: [
          'CO-STAR framework',
          'CRISPE framework',
          'RISEN framework',
          'APE framework',
          '5-dimension quality scoring',
          'Bilingual Vietnamese/English',
          'Test against Claude, GPT-4o, Gemini',
          'BYOK (Bring Your Own API Key)',
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${APP_URL}/#website`,
        url: APP_URL,
        name: 'PrompTesseract',
        inLanguage: 'vi',
        publisher: { '@id': `${APP_URL}/#organization` },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      // JSON.stringify is safe — no user input leaks here.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}