import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';
import { ImageClient } from '@/components/prompts/ImageClient';

import { getServerLocale, serverT } from '@/lib/i18n-server';

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$Image Prompt Mode · Tối ưu prompt Midjourney / DALL-E · PrompTesseract` };
}


export default function ImagePage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">
          🖼️ Image Prompt Mode
        </h1>
        <p className="mt-2 text-muted-foreground">
          Chuyên tối ưu prompt cho AI tạo ảnh: Midjourney, DALL-E 3, Stable Diffusion.
          Thêm lighting, composition, style, color palette, parameters.
        </p>
        <div className="mt-8">
          <ImageClient />
        </div>
      </main>
      <LandingFooter />
    </>
  );
}
