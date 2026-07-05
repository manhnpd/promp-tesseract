import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { ChainClient } from '@/components/prompts/ChainClient';

export const metadata = {
  title: 'Prompt Chaining · Tách prompt phức tạp thành sub-tasks',
  description: 'Tự động chia nhỏ prompt phức tạp thành chuỗi sub-tasks có thứ tự.',
};

export default function ChainPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">⛓️ Prompt Chaining</h1>
        <p className="mt-2 text-muted-foreground">
          Prompt quá phức tạp? AI sẽ tự decompose thành chuỗi 2-5 sub-tasks có thứ tự,
          mỗi sub-task là 1 prompt độc lập có thể chạy riêng.
        </p>
        <div className="mt-8">
          <ChainClient />
        </div>
      </main>
      <Footer />
    </>
  );
}
