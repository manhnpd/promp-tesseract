import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForms';
import { AuthShell } from '@/components/auth/AuthShell';
import { isProviderConfigured } from '@/lib/oauth';

export const metadata = { title: 'Đăng nhập · Prompt Optimizer' };

const BENEFITS = [
  { text: 'Hơn 1.000 gợi ý đã được kiểm chứng qua thực chiến' },
  { text: 'Trình tối ưu hóa lời nhắc được hỗ trợ bởi AI' },
  { text: 'Kỹ năng & Gói, chỉ cần một lần cài đặt.' },
];

export default function LoginPage() {
  // Compute provider availability server-side so the OAuth buttons can be
  // disabled (instead of 503-failing on click) when an env is missing.
  const providers = {
    google: isProviderConfigured('google'),
    github: isProviderConfigured('github'),
  };
  return (
    <AuthShell
      mode="login"
      brandHeadline="Chào mừng trở lại!"
      brandDescription="Đăng nhập để tiếp tục với các gợi ý, Kỹ năng và Gói của bạn."
      benefits={BENEFITS}
    >
      <Suspense>
        <AuthForm initialMode="login" providers={providers} />
      </Suspense>
    </AuthShell>
  );
}