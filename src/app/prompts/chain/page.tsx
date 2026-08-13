import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ChainClient } from '@/components/prompts/ChainClient';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return {
    title: `${serverT('chain.title', locale)} · PrompTesseract`,
    description: serverT('chain.description', locale),
  };
}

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
      <LandingFooter />
    </>
  );
}
