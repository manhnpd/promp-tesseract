import { Suspense } from 'react';
import { AuthForm } from '@/components/auth/AuthForms';
import { AuthShell } from '@/components/auth/AuthShell';

export const metadata = { title: 'Đăng nhập · Prompt Optimizer' };

const BENEFITS = [
  { text: 'Hơn 1.000 gợi ý đã được kiểm chứng qua thực chiến' },
  { text: 'Trình tối ưu hóa lời nhắc được hỗ trợ bởi AI' },
  { text: 'Kỹ năng & Gói, chỉ cần một lần cài đặt.' },
];

export default function LoginPage() {
  return (
    <AuthShell
      mode="login"
      brandHeadline="Chào mừng trở lại!"
      brandDescription="Đăng nhập để tiếp tục với các gợi ý, Kỹ năng và Gói của bạn."
      benefits={BENEFITS}
    >
      <Suspense>
        <AuthForm initialMode="login" />
      </Suspense>
    </AuthShell>
  );
}