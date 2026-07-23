import { notFound } from 'next/navigation';
import { getServerLocale, serverT } from '@/lib/i18n-server';
import Link from 'next/link';
import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { queryAll, queryOne } from '@/lib/db';
import { RelativeTime } from '@/components/ui/RelativeTime';

interface PageProps {
  params: Promise<{ email: string }>;
}

export async function generateMetadata({ params }: PageProps) {
  const { email } = await params;
  const decoded = decodeURIComponent(email);
  return {
    title: `Hồ sơ ${decoded}`,
    description: `Các prompt công khai của ${decoded} trên PrompTesseract.`,
  };
}

interface ProfileUser {
  id: number;
  email: string;
  name: string | null;
  created_at: string;
}

interface ProfilePrompt {
  id: number;
  slug: string;
  original: string;
  enhanced: string;
  quality: {
    clarity: number;
    specificity: number;
    completeness: number;
    structure: number;
    effectiveness: number;
  };
  view_count: number;
  created_at: string;
}

export default async function UserProfilePage({ params }: PageProps) {
  const { email } = await params;
  const decoded = decodeURIComponent(email);
  const normalized = decoded.trim().toLowerCase();

  const userRow = (await queryOne<ProfileUser>(
    'SELECT id, email, name, created_at FROM users WHERE email = ?',
    [normalized],
  ));
  if (!userRow) notFound();

  const promptRows = (await queryAll(
    `SELECT id, slug, original, enhanced, quality, view_count, created_at
     FROM prompts WHERE user_id = ? AND is_public = 1 ORDER BY created_at DESC LIMIT 50`,
    [userRow.id],
  )) as Array<{
    id: number;
    slug: string;
    original: string;
    enhanced: string;
    quality: string;
    view_count: number;
    created_at: string;
  }>;

  const prompts: ProfilePrompt[] = promptRows.map((p) => ({
    ...p,
    quality: safeParse(p.quality, {
      clarity: 0,
      specificity: 0,
      completeness: 0,
      structure: 0,
      effectiveness: 0,
    }),
  }));

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <Link href="/gallery" className="text-sm text-muted-foreground hover:text-foreground">
          ← Gallery
        </Link>
        <div className="mt-3 flex items-center gap-4">
          <div className="grid h-16 w-16 place-items-center rounded-full bg-primary/15 text-2xl font-bold text-primary">
            {(userRow.name || userRow.email)[0]!.toUpperCase()}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{userRow.name || userRow.email.split('@')[0]}</h1>
            <p className="text-sm text-muted-foreground">{userRow.email}</p>
            <p className="text-xs text-muted-foreground">
              Tham gia <RelativeTime from={userRow.created_at} />
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <StatBox label="Prompts công khai" value={prompts.length} />
          <StatBox
            label="Tổng lượt xem"
            value={prompts.reduce((a, p) => a + (p.view_count || 0), 0)}
          />
          <StatBox
            label="Quality trung bình"
            value={avgQuality(prompts)}
          />
        </div>

        <h2 className="mt-12 text-xl font-semibold">Prompts công khai</h2>
        {prompts.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">Chưa có prompt công khai nào.</p>
        ) : (
          <div className="mt-4 grid gap-3">
            {prompts.map((p) => {
              const q = p.quality;
              const avg = Math.round(
                (q.clarity + q.specificity + q.completeness + q.structure + q.effectiveness) / 5,
              );
              return (
                <Link
                  key={p.id}
                  href={`/gallery/${p.id}`}
                  className="block rounded-2xl border border-border bg-card/60 p-4 hover:border-primary/40 hover:shadow-lg"
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <RelativeTime from={p.created_at} />
                    <span className="rounded-full bg-primary/15 px-2 py-0.5 text-primary">
                      {avg}/100
                    </span>
                  </div>
                  <div className="mt-2 line-clamp-2 text-sm">{p.enhanced}</div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <span className="line-clamp-1">{p.original}</span>
                    <span>👁 {p.view_count}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
      <LandingFooter />
    </>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-4 text-center">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function avgQuality(
  prompts: Array<{
    quality: {
      clarity: number;
      specificity: number;
      completeness: number;
      structure: number;
      effectiveness: number;
    };
  }>,
) {
  if (!prompts.length) return 0;
  const sum = prompts.reduce((a, p) => {
    const q = p.quality || ({} as ProfilePrompt['quality']);
    return a + (q.clarity + q.specificity + q.completeness + q.structure + q.effectiveness) / 5;
  }, 0);
  return Math.round(sum / prompts.length);
}

function safeParse<T>(text: string, fb: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fb;
  }
}
