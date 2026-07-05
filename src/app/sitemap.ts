import { dataListPublicPrompts } from '@/lib/data';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

export default async function sitemap() {
  const baseRoutes = [
    '',
    '/gallery',
    '/batch',
    '/prompts/image',
    '/prompts/chain',
    '/pricing',
    '/docs',
    '/about',
    '/privacy',
    '/terms',
    '/login',
    '/signup',
    '/forgot-password',
  ];
  const seoTopics = ['marketers', 'developers', 'teachers', 'business', 'chatgpt', 'claude'];

  const staticRoutes = [...baseRoutes, ...seoTopics.map((t) => `/for/${t}`)].map(
    (route) => ({
      url: `${APP_URL}${route}`,
      lastModified: new Date(),
      changeFrequency: 'weekly' as const,
      priority: route === '' ? 1 : route.startsWith('/for/') ? 0.7 : 0.5,
    }),
  );

  const dynamic: Array<{
    url: string;
    lastModified: Date;
    changeFrequency: 'monthly';
    priority: number;
  }> = [];
  try {
    const prompts = await dataListPublicPrompts(1000);
    for (const p of prompts) {
      dynamic.push({
        url: `${APP_URL}/gallery/${p.id}`,
        lastModified: new Date(p.created_at),
        changeFrequency: 'monthly',
        priority: 0.4,
      });
    }
  } catch {
    /* table may not exist yet */
  }

  return [...staticRoutes, ...dynamic];
}
