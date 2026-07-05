import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { BatchClient } from '@/components/batch/BatchClient';
import { dataGetUser } from '@/lib/data';
import { getUserPlan, dailyLimit } from '@/lib/subscriptions';

export const metadata = {
  title: 'Batch Enhance · Tối ưu nhiều prompt cùng lúc',
  description: 'Upload file CSV/TXT, tối ưu hàng loạt và xuất kết quả.',
};

export default async function BatchPage() {
  const user = await dataGetUser();
  const plan = user ? await getUserPlan(Number(user.id)) : 'free';
  const limit = dailyLimit(plan as 'free' | 'pro' | 'team');

  // Note: remaining could be computed by reading ratelimit.ts in-memory store.
  // For accuracy, the real-time count comes from `/api/batch` returning 429.
  // We show `limit` as a conservative estimate here.
  const remaining = limit;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Batch Enhance</h1>
        <p className="mt-2 text-muted-foreground">
          Tối ưu nhiều prompt cùng lúc. Upload file .txt hoặc .csv, hoặc dán trực tiếp danh sách.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Cần đăng nhập. Mỗi request tối đa 50 prompt.
        </p>
        <div className="mt-8">
          <BatchClient
            initialRemaining={remaining}
            initialLimit={limit}
            initialPlan={plan as 'free' | 'pro' | 'team'}
          />
        </div>
      </main>
      <Footer />
    </>
  );
}
