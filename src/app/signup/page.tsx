import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForms';
import { AuthShell } from '@/components/auth/AuthShell';
import { isProviderConfigured } from '@/lib/oauth';

export const metadata = { title: 'Đăng ký · Prompt Optimizer' };

const BENEFITS = [
  { text: 'Miễn phí vĩnh viễn — không cần thẻ tín dụng' },
  { text: '30 gợi ý AI mỗi ngày ngay khi đăng ký' },
  { text: 'Lưu & đồng bộ prompt trên mọi thiết bị' },
];

export default function SignupPage() {
  const providers = {
    google: isProviderConfigured('google'),
    github: isProviderConfigured('github'),
  };
  return (
    <AuthShell
      mode="signup"
      brandHeadline="Bắt đầu miễn phí trong 30 giây"
      brandDescription="Tạo tài khoản để truy cập hàng nghìn gợi ý AI, kỹ năng và gói prompt chuyên nghiệp."
      benefits={BENEFITS}
    >
      <Suspense>
        <AuthForm initialMode="signup" providers={providers} />
      </Suspense>
    </AuthShell>
  );
}