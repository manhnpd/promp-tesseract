import { Header } from '@/components/landing/Header';
import { LandingFooter } from '@/components/landing/LandingSections';

import { getServerLocale, serverT } from '@/lib/i18n-server';

// Same as /terms — privacy copy is essentially static.
export const revalidate = 3600;

export async function generateMetadata() {
  const locale = await getServerLocale();
  return { title: `$Chính sách bảo mật · PrompTesseract` };
}


export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-12 sm:py-16">
        <h1 className="text-3xl font-bold sm:text-4xl">Chính sách bảo mật</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Cập nhật lần cuối: {new Date().toLocaleDateString('vi-VN')}
        </p>

        <Section title="Dữ liệu chúng tôi thu thập">
          <ul className="list-disc space-y-1 pl-6">
            <li>
              <strong>Email và mật khẩu</strong>: khi bạn tạo tài khoản (mật khẩu được
              hash bằng bcrypt).
            </li>
            <li>
              <strong>Prompt bạn gửi</strong>: chỉ để xử lý và trả kết quả. Không dùng
              để train AI. Không chia sẻ bên thứ ba.
            </li>
            <li>
              <strong>Prompt công khai</strong>: nếu bạn bấm "Công khai", prompt sẽ hiển
              thị ở trang Gallery — bạn có thể ẩn lại bất kỳ lúc nào.
            </li>
          </ul>
        </Section>

        <Section title="Cookies & Session">
          Chúng tôi dùng cookie phiên được mã hoá (iron-session) để giữ bạn đăng nhập.
          Cookie không chứa thông tin nhạy cảm và bạn có thể xoá bất kỳ lúc nào.
        </Section>

        <Section title="Bên thứ ba">
          Prompt của bạn được gửi đến một trong các LLM provider:{' '}
          <strong>Google Gemini</strong>, <strong>Anthropic Claude</strong>,{' '}
          <strong>OpenAI</strong>. Mỗi provider có chính sách riêng — xem tại website
          của họ. Chúng tôi không kiểm soát cách họ xử lý dữ liệu khi nhận được.
        </Section>

        <Section title="Quyền của bạn">
          Bạn có thể xoá tài khoản và mọi prompt liên quan bất kỳ lúc nào qua trang
          <strong> Cài đặt</strong>.
        </Section>

        <Section title="Liên hệ">
          Mọi câu hỏi về bảo mật xin gửi về GitHub Issues.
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
