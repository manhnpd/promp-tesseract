/**
 * Blog post registry. Each post is hardcoded here for now — we can
 * migrate to MDX or a CMS later without changing the public shape
 * (slug, title, description, publishedAt, readingMinutes, body).
 *
 * Adding a post: write the page component at
 * `src/app/blog/<slug>/page.tsx` and add the entry below.
 */

export interface BlogPostMeta {
  slug: string;
  title: string;
  description: string;
  publishedAt: string; // ISO
  readingMinutes: number;
  /** Target SEO keywords (used in metadata + JSON-LD keywords) */
  keywords: string[];
}

export const BLOG_POSTS: BlogPostMeta[] = [
  {
    slug: 'co-star-framework-huong-dan-cho-nguoi-moi',
    title: 'CO-STAR Framework là gì? Hướng dẫn cho người mới bắt đầu',
    description:
      'CO-STAR là khung viết prompt phổ biến nhất hiện nay. Bài viết giải thích từng chữ cái, ví dụ thực tế và so sánh với CRISPE, RISEN, APE.',
    publishedAt: '2026-07-18T00:00:00.000Z',
    readingMinutes: 6,
    keywords: [
      'CO-STAR framework',
      'viết prompt AI',
      'prompt engineering tiếng Việt',
      'CO-STAR là gì',
    ],
  },
  {
    slug: 'crispe-framework-huong-dan-cho-nguoi-moi',
    title: 'CRISPE Framework là gì? Hướng dẫn cho người mới bắt đầu',
    description:
      'CRISPE là khung viết prompt chuyên sâu cho nghiên cứu và phân tích. So sánh CRISPE với CO-STAR, RISEN, APE kèm ví dụ thực tế.',
    publishedAt: '2026-07-18T00:00:00.000Z',
    readingMinutes: 7,
    keywords: [
      'CRISPE framework',
      'viết prompt AI',
      'prompt engineering tiếng Việt',
      'CRISPE là gì',
      'prompt phân tích',
    ],
  },
  {
    slug: 'risen-framework-huong-dan-cho-nguoi-moi',
    title: 'RISEN Framework là gì? Hướng dẫn cho người mới bắt đầu',
    description:
      'RISEN là khung viết prompt tối ưu cho code, workflow và task lặp lại. So sánh với CO-STAR, CRISPE, APE kèm ví dụ refactor code thực tế.',
    publishedAt: '2026-07-18T00:00:00.000Z',
    readingMinutes: 7,
    keywords: [
      'RISEN framework',
      'viết prompt AI',
      'prompt engineering tiếng Việt',
      'RISEN là gì',
      'prompt cho code',
      'workflow automation',
    ],
  },
  {
    slug: 'ape-framework-huong-dan-cho-nguoi-moi',
    title: 'APE Framework là gì? Hướng dẫn cho người mới bắt đầu',
    description:
      'APE là khung viết prompt đơn giản nhất — chỉ 3 thành phần. Phù hợp prompt ngắn, prototype nhanh và người mới bắt đầu với ChatGPT.',
    publishedAt: '2026-07-18T00:00:00.000Z',
    readingMinutes: 6,
    keywords: [
      'APE framework',
      'viết prompt AI',
      'prompt engineering tiếng Việt',
      'APE là gì',
      'prompt cho người mới',
    ],
  },
  {
    slug: '5-loi-pho-bien-khi-dung-chatgpt-tieng-viet',
    title: '5 lỗi phổ biến khi dùng ChatGPT mà người Việt hay mắc',
    description:
      'Tổng hợp 5 lỗi phổ biến nhất khi người Việt viết prompt cho ChatGPT — từ prompt mơ hồ, thiếu context, đến trộn lẫn Việt-Anh — kèm cách sửa.',
    publishedAt: '2026-07-18T00:00:00.000Z',
    readingMinutes: 8,
    keywords: [
      'lỗi dùng ChatGPT',
      'ChatGPT tiếng Việt',
      'cách viết prompt',
      'mẹo dùng ChatGPT',
      'prompt engineering tiếng Việt',
    ],
  },
];

export function listBlogPosts(): BlogPostMeta[] {
  return [...BLOG_POSTS].sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
  );
}

export function getBlogPost(slug: string): BlogPostMeta | undefined {
  return BLOG_POSTS.find((p) => p.slug === slug);
}
