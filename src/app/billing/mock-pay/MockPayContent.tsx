'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CreditCard, Lock, Loader2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';

type Plan = 'pro' | 'team';

const PLAN_DETAILS: Record<
  Plan,
  { name: string; price: string; features: string[] }
> = {
  pro: {
    name: 'Pro',
    price: '$9 / tháng',
    features: [
      '1.000.000 token AI / tháng',
      '300 lượt enhance / ngày',
      'Tất cả LLM (Claude, GPT, Gemini)',
      'BYOK + Export batch + Priority support',
    ],
  },
  team: {
    name: 'Team',
    price: '$29 / user / tháng',
    features: [
      'Token không giới hạn',
      '2000 lượt enhance / ngày',
      'Shared workspace + Audit log',
      'SSO + Custom branding + SLA 99.9%',
    ],
  },
};

export function MockPayContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();

  const sessionId = searchParams.get('session_id');
  const planParam = searchParams.get('plan');
  const plan: Plan = planParam === 'team' ? 'team' : 'pro';

  const [step, setStep] = useState<'review' | 'processing' | 'success' | 'error'>('review');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4242');
  const [expiry, setExpiry] = useState('12/27');
  const [cvc, setCvc] = useState('123');
  const [errorMsg, setErrorMsg] = useState('');

  // If user lands here without a session_id, show error
  useEffect(() => {
    if (!sessionId) {
      setStep('error');
      setErrorMsg('Không tìm thấy session_id. Vui lòng bắt đầu từ trang /pricing.');
    }
  }, [sessionId]);

  async function handlePay() {
    if (!sessionId) return;
    setStep('processing');

    // Simulate network latency to feel like a real gateway
    await new Promise((r) => setTimeout(r, 1500));

    // Luhn-style "validation" — reject obviously bad cards for fun
    const digits = cardNumber.replace(/\s/g, '');
    if (digits.length < 13 || digits.length > 19) {
      setStep('error');
      setErrorMsg('Số thẻ không hợp lệ. Thử 4242 4242 4242 4242.');
      return;
    }
    if (!/^\d{2}\/\d{2}$/.test(expiry)) {
      setStep('error');
      setErrorMsg('Ngày hết hạn không hợp lệ. Định dạng MM/YY.');
      return;
    }
    if (cvc.length < 3) {
      setStep('error');
      setErrorMsg('CVC phải có ít nhất 3 chữ số.');
      return;
    }

    // Confirm via mock-checkout API
    try {
      const res = await fetch('/api/billing/mock-checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, confirm: true, cardNumber: digits }),
      });
      const body = await res.json();
      if (!res.ok) {
        setStep('error');
        setErrorMsg(body.message ?? `Lỗi ${res.status}`);
        return;
      }
      setStep('success');
      toast.success('[MOCK] Thanh toán thành công', body.message);
      // Redirect to /billing/success which will detect the new plan
      setTimeout(() => {
        router.push(`/billing/success?session_id=${sessionId}&mock=1`);
      }, 1000);
    } catch (err) {
      setStep('error');
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi không xác định');
    }
  }

  const details = PLAN_DETAILS[plan];

  return (
    <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-4 py-8">
      <div className="w-full rounded-2xl border border-amber-200 bg-amber-50/40 p-1 shadow-xl dark:border-amber-900/40 dark:bg-amber-950/20">
        <div className="rounded-xl bg-card p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-dashed border-amber-300 pb-3 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              MOCK PAYMENT GATEWAY — không tính phí thật
            </span>
          </div>

          {step === 'review' && (
            <>
              <h1 className="text-xl font-bold">Hoàn tất thanh toán</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Gói <span className="font-semibold text-foreground">{details.name}</span> · {details.price}
              </p>

              <ul className="mt-4 space-y-1.5 text-sm">
                {details.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-6 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-muted-foreground">
                    Số thẻ (giả lập)
                  </label>
                  <div className="relative">
                    <CreditCard className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="w-full rounded-md border border-border bg-background pl-9 pr-3 py-2 text-sm font-mono focus:border-primary focus:outline-none"
                      maxLength={23}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      Hết hạn
                    </label>
                    <input
                      type="text"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      placeholder="MM/YY"
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none"
                      maxLength={5}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">
                      CVC
                    </label>
                    <input
                      type="text"
                      value={cvc}
                      onChange={(e) => setCvc(e.target.value)}
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm font-mono focus:border-primary focus:outline-none"
                      maxLength={4}
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={handlePay}
                className="mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Lock className="mr-2 h-4 w-4" />
                Thanh toán {details.price}
              </button>
              <Link
                href="/pricing"
                className="mt-2 block text-center text-xs text-muted-foreground hover:text-foreground"
              >
                Huỷ và quay lại
              </Link>
            </>
          )}

          {step === 'processing' && (
            <div className="py-8 text-center">
              <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />
              <p className="mt-4 text-sm text-muted-foreground">
                Đang xử lý thanh toán...
              </p>
            </div>
          )}

          {step === 'success' && (
            <div className="py-8 text-center">
              <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
              <p className="mt-4 font-semibold">Thanh toán thành công!</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Đang chuyển đến trang xác nhận...
              </p>
            </div>
          )}

          {step === 'error' && (
            <div className="py-8 text-center">
              <AlertTriangle className="mx-auto h-12 w-12 text-destructive" />
              <p className="mt-4 font-semibold text-destructive">Lỗi thanh toán</p>
              <p className="mt-1 text-sm text-muted-foreground">{errorMsg}</p>
              <button
                onClick={() => {
                  setStep('review');
                  setErrorMsg('');
                }}
                className="mt-4 inline-flex h-9 items-center rounded-lg border border-border px-4 text-sm hover:bg-secondary"
              >
                Thử lại
              </button>
              <Link
                href="/pricing"
                className="ml-2 text-xs text-muted-foreground hover:text-foreground"
              >
                Huỷ
              </Link>
            </div>
          )}
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Session: <code className="font-mono">{sessionId}</code>
      </p>
    </main>
  );
}