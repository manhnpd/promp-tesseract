import { Header } from '@/components/landing/Header';
import { Hero } from '@/components/landing/Hero';
import { Features } from '@/components/landing/Features';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { Footer } from '@/components/landing/Footer';
import { EnhanceWorkspace } from '@/components/EnhanceWorkspace';

export default function Home({
  searchParams,
}: {
  searchParams: Promise<{ example?: string; autorun?: string; onboard?: string; template?: string }>;
}) {
  return (
    <>
      <Header />
      <main>
        <Hero />

        <HomeWorkspace searchParams={searchParams} />

        <Features />
        <HowItWorks />
      </main>
      <Footer />
    </>
  );
}

async function HomeWorkspace({
  searchParams,
}: {
  searchParams: Promise<{ example?: string; autorun?: string; onboard?: string; template?: string }>;
}) {
  const params = await searchParams;
  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
      <EnhanceWorkspace
        defaultExample={params.example}
        autorun={params.autorun === '1'}
        onboard={params.onboard === '1'}
      />
    </section>
  );
}
