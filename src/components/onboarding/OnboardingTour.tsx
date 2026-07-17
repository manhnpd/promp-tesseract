'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/i18n';
import { useRouter, usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/enhance/Select';

const STORAGE_KEY = 'pt_onboarded_v1';
const TARGET = 3; // number of enhancements to "unlock" the Pro tip

interface Step {
  title: string;
  body: string;
  cta?: { label: string; href?: string; onClick?: () => void };
}

const STEPS: Step[] = [
  {
    title: '👋 Chào mừng bạn!',
    body: 'PrompTesseract giúp bạn biến prompt sơ sài thành prompt production-ready chỉ trong 5 giây. Hãy làm quen 3 bước sau.',
  },
  {
    title: '⚡ Thử ngay với ví dụ có sẵn',
    body: 'Bấm một trong các nút mẫu ở Hero, hoặc gõ prompt của bạn vào ô bên dưới. Nhấn Tối ưu prompt (hoặc ⌘+Enter) để chạy.',
    cta: {
      label: 'Cuộn xuống workspace',
      onClick: () => {
        document.getElementById('enhance-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      },
    },
  },
  {
    title: '💾 Lưu lại để dùng sau',
    body: 'Sau khi có kết quả, bấm "Lưu" để thêm vào Dashboard cá nhân. Bạn có thể tái sử dụng, đăng công khai lên Gallery, hoặc share qua link.',
  },
];

/**
 * OnboardingTour — a 3-step modal shown to first-time users when ?onboard=1
 * is in the URL and `pt_onboarded_v1` is not yet set in localStorage.
 *
 * Persistence: dismiss → set localStorage timestamp; never shows again on
 * the same device. Replay via Settings > "Xem lại hướng dẫn" (future).
 */
export function OnboardingTour() {
  const { t } = useT();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (pathname !== '/') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('onboard') !== '1') return;
    if (localStorage.getItem(STORAGE_KEY)) return;
    setOpen(true);
  }, [pathname]);

  function dismiss(markComplete = true) {
    setOpen(false);
    if (markComplete && typeof window !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ ts: Date.now() }));
      } catch { /* noop */ }
      // Clean URL so a refresh doesn't re-trigger
      const params = new URLSearchParams(window.location.search);
      params.delete('onboard');
      const qs = params.toString();
      router.replace(qs ? `/?${qs}` : '/', { scroll: false });
    }
  }

  function next() {
    if (step < STEPS.length - 1) {
      setStep(step + 1);
    } else {
      dismiss(true);
    }
  }

  function prev() {
    if (step > 0) setStep(step - 1);
  }

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <Modal
      open={open}
      onClose={() => dismiss(true)}
      title={current.title}
      description={current.body}
      size="md"
      dismissible={false}
      hideCloseButton
      footer={
        <>
          <div className="mr-auto flex items-center gap-2 text-xs text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Bước {step + 1} / {STEPS.length}
            <span className="ml-2 hidden sm:inline">
              ({TARGET} lượt tối ưu để mở khoá Pro tip)
            </span>
          </div>
          {step > 0 ? (
            <Button variant="outline" size="sm" onClick={prev}>
              Quay lại
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => dismiss(false)}>
              Bỏ qua
            </Button>
          )}
          {current.cta?.onClick && step === 1 ? (
            <Button size="sm" onClick={current.cta.onClick}>
              {current.cta.label}
            </Button>
          ) : (
            <Button size="sm" onClick={next}>
              {isLast ? 'Bắt đầu thôi! 🎉' : 'Tiếp'}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3">
        {/* Step indicator dots */}
        <div className="flex items-center justify-center gap-1.5">
          {STEPS.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Bước ${i + 1}`}
              onClick={() => setStep(i)}
              className={`h-1.5 rounded-full transition-all ${
                i === step ? 'w-8 bg-primary' : 'w-1.5 bg-muted-foreground/30 hover:bg-muted-foreground/60'
              }`}
            />
          ))}
        </div>
        <p className="text-center text-sm leading-relaxed text-muted-foreground">
          {current.body}
        </p>
      </div>
    </Modal>
  );
}