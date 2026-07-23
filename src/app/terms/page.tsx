import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';

import { getServerLocale, serverT } from '@/lib/i18n-server';

// Legal copy changes infrequently — hourly ISR is a safety net for
// compliance updates, not a hot path.
export const revalidate = 3600;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$Điều khoản sử dụng · PrompTesseract` };
}


export default function TermsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Điều khoản sử dụng</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Bằng việc sử dụng PrompTesseract, bạn đồng ý với các điều khoản sau.
        </p>

        <Section title="Sử dụng hợp lệ">
          Không dùng dịch vụ để tạo nội dung vi phạm pháp luật, bạo lực, phân biệt chủng
          tộc, hoặc bất kỳ mục đích có hại nào.
        </Section>

        <Section title="Không đảm bảo chất lượng">
          Đầu ra từ LLM có thể sai. Hãy luôn review và kiểm tra lại thông tin quan
          trọng.
        </Section>

        <Section title="Sở hữu nội dung">
          Bạn giữ toàn quyền sở hữu prompt bạn tạo. Public prompt được cấp giấy phép
          chia sẻ không thương mại.
        </Section>

        <Section title="Giới hạn trách nhiệm">
          PrompTesseract không chịu trách nhiệm cho thiệt hại phát sinh từ việc sử
          dụng dịch vụ.
        </Section>

        <Section title="Thay đổi điều khoản">
          Chúng tôi có thể cập nhật điều khoản. Việc tiếp tục sử dụng đồng nghĩa với
          việc chấp nhận phiên bản mới.
        </Section>
      </main>
      <LandingFooter />
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="mt-2 text-muted-foreground">{children}</div>
    </section>
  );
}
