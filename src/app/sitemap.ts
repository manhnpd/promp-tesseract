import { dataListPublicPrompts } from '@/lib/data';
import { BLOG_POSTS } from '@/lib/blog';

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
    '/blog',
    '/roadmap',
    '/status',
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

  // Blog posts — high priority (0.8) since they're fresh content.
  for (const post of BLOG_POSTS) {
    dynamic.push({
      url: `${APP_URL}/blog/${post.slug}`,
      lastModified: new Date(post.publishedAt),
      changeFrequency: 'monthly',
      priority: 0.8,
    });
  }

  return [...staticRoutes, ...dynamic];
}
