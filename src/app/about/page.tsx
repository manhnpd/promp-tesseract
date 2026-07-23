import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';

import { getServerLocale, serverT } from '@/lib/i18n-server';

// Static, content-only page — revalidate hourly so a copy edit propagates
// without a redeploy, but anonymous traffic doesn't re-render on every hit.
export const revalidate = 3600;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$Giới thiệu · PrompTesseract` };
}


export default function AboutPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Về PrompTesseract</h1>
        <p className="mt-3 text-muted-foreground">
          Công cụ AI giúp biến prompt ngắn thành prompt production-ready, áp dụng các
          framework nổi tiếng như <strong>CO-STAR</strong>, <strong>CRISPE</strong>,{' '}
          <strong>RISEN</strong>. Tích hợp giải thích thay đổi, điểm chất lượng,
          và test trực tiếp với model.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Triết lý</h2>
        <p className="mt-2 text-muted-foreground">
          Chúng tôi tin rằng viết prompt tốt là kỹ năng quan trọng nhất khi dùng AI.
          PrompTesseract không chỉ đưa cho bạn prompt đã được tối ưu — nó còn{' '}
          <strong>giải thích vì sao</strong>, để bạn học được cách viết.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Tính năng</h2>
        <ul className="mt-2 list-disc space-y-1 pl-6 text-muted-foreground">
          <li>🪄 AI Enhance với CO-STAR / CRISPE / RISEN / APE</li>
          <li>📊 Quality Score (5 chiều: rõ ràng, cụ thể, đầy đủ, cấu trúc, hiệu quả)</li>
          <li>🔍 Diff visual giữa prompt gốc và prompt mới</li>
          <li>💡 Giải thích từng thay đổi</li>
          <li>⚗️ Test prompt trực tiếp với model thật</li>
          <li>🪄 Magic Refine — AI tự cải tiến dựa trên feedback</li>
          <li>🖼️ Image Prompt Mode cho Midjourney / DALL-E / Stable Diffusion</li>
          <li>🔗 Prompt Chaining — tự decompose prompt phức tạp</li>
          <li>📦 Batch Enhance — xử lý CSV/TXT hàng loạt</li>
          <li>🌐 Public Gallery — khám phá prompt hay từ cộng đồng</li>
          <li>👤 Tài khoản miễn phí để lưu trữ</li>
          <li>🔒 Privacy Mode — không log, không cache</li>
          <li>🛡️ Multi-model với fallback (Gemini, Claude, GPT)</li>
        </ul>

        <h2 className="mt-10 text-2xl font-semibold">Đóng góp</h2>
        <p className="mt-2 text-muted-foreground">
          Mọi ý kiến đóng góp, báo lỗi hoặc đề xuất tính năng xin gửi về GitHub.
        </p>
      </main>
      <LandingFooter />
    </>
  );
}
