import { redirect } from 'next/navigation';
import { Header } from '@/components/landing/Header';
import { Footer } from '@/components/landing/Footer';
import { dataGetUser } from '@/lib/data';
import { ChatWorkspace } from '@/components/chat/ChatWorkspace';

export const metadata = {
  title: 'AI Assistant · Prompt Optimizer',
  description: 'Trợ lý AI giúp bạn viết prompt chất lượng cao — streaming.',
};

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  const user = await dataGetUser();
  if (!user) {
    redirect('/login?next=/chat');
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
        <ChatWorkspace userName={user.name ?? user.email} />
      </main>
      <Footer />
    </>
  );
}