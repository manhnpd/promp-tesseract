'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { QrCode, Clock, Copy, CheckCircle2, AlertTriangle, Banknote, Smartphone } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { PLAN_LABELS, PLAN_PRICES_VND, PLAN_PRICES_USD } from '@/lib/subscription-plans';

type Plan = 'pro' | 'team';

export function VietQrContent() {
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToast();

  const sessionId = search.get('session_id');
  const planParam = search.get('plan');
  const plan: Plan = planParam === 'team' ? 'team' : 'pro';

  const [step, setStep] = useState<'loading' | 'ready' | 'error'>('loading');
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(null);
  const [bankName, setBankName] = useState('');
  const [accountNo, setAccountNo] = useState('');
  const [accountName, setAccountName] = useState('');
  const [amountVnd, setAmountVnd] = useState(0);
  const [addInfo, setAddInfo] = useState('');
  const [_expiresInSec, setExpiresInSec] = useState(0);
  const [countdown, setCountdown] = useState(0);
  const [copied, setCopied] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Fetch QR on mount
  useEffect(() => {
    if (!sessionId || !planParam) {
      setStep('error');
      setErrorMsg('Thiếu session_id. Vui lòng bắt đầu từ /pricing.');
      return;
    }
    let cancelled = false;
    fetch('/api/billing/vietqr-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan }),
    })
      .then(async (res) => {
        const body = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setStep('error');
          setErrorMsg(body.message ?? `Lỗi ${res.status}`);
          return;
        }
        setQrImageUrl(body.qrImageUrl);
        setBankName(body.bank.code);
        setAccountNo(body.bank.accountNo);
        setAccountName(body.bank.accountName);
        setAmountVnd(body.amountVnd);
        setAddInfo(body.addInfo);
        setExpiresInSec(body.expiresInSec);
        setCountdown(body.expiresInSec);
        setStep('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setStep('error');
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi không xác định');
      });
    return () => {
      cancelled = true;
    };
  }, [sessionId, planParam, plan]);

  // Countdown
  useEffect(() => {
    if (step !== 'ready' || countdown <= 0) return;
    const t = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [step, countdown]);

  function formatVnd(n: number): string {
    return new Intl.NumberFormat('vi-VN').format(n) + ' ₫';
  }

  function formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success('Đã copy', label);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Không thể copy');
    }
  }

  if (step === 'error') {
    return (
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-4 py-8 text-center">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <h1 className="mt-4 text-xl font-bold">Không thể tạo QR</h1>
        <p className="mt-2 text-sm text-muted-foreground">{errorMsg}</p>
        <Link
          href="/pricing"
          className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Quay lại /pricing
        </Link>
      </main>
    );
  }

  if (step === 'loading') {
    return (
      <main className="mx-auto flex min-h-[80vh] max-w-md flex-col items-center justify-center px-4 py-8 text-center">
        <div className="h-12 w-12 animate-pulse rounded-full bg-secondary" />
        <p className="mt-4 text-sm text-muted-foreground">Đang tạo mã QR…</p>
      </main>
    );
  }

  const details = {
    name: PLAN_LABELS[plan],
    price: `$${PLAN_PRICES_USD[plan].monthly} / tháng`,
    vnd: PLAN_PRICES_VND[plan].monthly,
  };
  const expired = countdown <= 0;

  return (
    <main className="mx-auto max-w-md px-4 py-8">
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-lg">
        {/* Header */}
        <div className="border-b border-border bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <QrCode className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-bold">Thanh toán VietQR</h1>
              <p className="text-xs text-muted-foreground">
                Quét QR bằng app ngân hàng để hoàn tất
              </p>
            </div>
          </div>
        </div>

        {/* QR */}
        <div className="px-6 py-6">
          {expired ? (
            <div className="flex aspect-square w-full items-center justify-center rounded-xl border-2 border-dashed border-border bg-secondary/30">
              <div className="text-center">
                <Clock className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium">QR đã hết hạn</p>
                <button
                  onClick={() => router.refresh()}
                  className="mt-2 text-xs text-primary hover:underline"
                >
                  Tạo QR mới
                </button>
              </div>
            </div>
          ) : qrImageUrl ? (
            <div className="flex justify-center">
              <Image
                src={qrImageUrl}
                alt={`VietQR thanh toán ${formatVnd(amountVnd)} cho gói ${details.name}`}
                className="h-72 w-72 rounded-xl border border-border bg-white p-2"
                width={288}
                height={288}
                unoptimized
                crossOrigin="anonymous"
              />
            </div>
          ) : null}

          {/* Countdown */}
          {!expired && (
            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Clock className="h-3 w-3" aria-hidden="true" />
              <span>QR hết hạn sau: {formatTime(countdown)}</span>
            </div>
          )}
        </div>

        {/* Details */}
        <div className="border-t border-border px-6 py-4">
          <dl className="space-y-2 text-sm">
            <DetailRow label="Gói" value={`${details.name} · ${details.price}`} />
            <DetailRow
              label="Số tiền"
              value={
                <span className="text-base font-bold text-foreground">
                  {formatVnd(amountVnd)}
                </span>
              }
            />
            <DetailRow
              label="Ngân hàng"
              value={
                <span className="inline-flex items-center gap-1">
                  <Banknote className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                  {bankName}
                </span>
              }
            />
            <DetailRow
              label="Số tài khoản"
              value={
                <button
                  type="button"
                  onClick={() => copy(accountNo, 'Số tài khoản')}
                  className="group inline-flex items-center gap-1.5 font-mono text-foreground hover:text-primary touch-manipulation"
                >
                  {accountNo}
                  {copied ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                  )}
                </button>
              }
            />
            <DetailRow
              label="Chủ tài khoản"
              value={<span className="font-medium uppercase">{accountName}</span>}
            />
            <DetailRow
              label="Nội dung CK"
              value={
                <button
                  type="button"
                  onClick={() => copy(addInfo, 'Nội dung chuyển khoản')}
                  className="group inline-flex items-center gap-1.5 font-mono text-foreground hover:text-primary touch-manipulation"
                  title="Quan trọng: ghi đúng nội dung để admin xác nhận thanh toán"
                >
                  <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                    {addInfo}
                  </span>
                  <Copy className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
                </button>
              }
            />
          </dl>
        </div>

        {/* Instructions */}
        <div className="border-t border-border bg-secondary/30 px-6 py-4">
          <div className="flex items-start gap-2 text-sm">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <ol className="list-decimal space-y-1 pl-4 text-sm text-muted-foreground">
              <li>Mở app ngân hàng (Vietcombank, MB Bank, Techcombank…)</li>
              <li>Chọn <strong>Quét QR</strong> hoặc <strong>Chuyển khoản</strong></li>
              <li>Nhập <strong>đúng nội dung</strong> ở trên để được xác nhận</li>
              <li>Sau khi CK thành công, gói sẽ được kích hoạt trong vài phút</li>
            </ol>
          </div>
        </div>

        {/* Support */}
        <div className="border-t border-border px-6 py-3 text-center">
          <p className="text-xs text-muted-foreground">
            Đã chuyển xong nhưng chưa thấy gói cập nhật?{' '}
            <Link
              href="mailto:support@promp-tesseract.app"
              className="text-primary hover:underline"
            >
              Liên hệ support
            </Link>
            {' '}với mã giao dịch.
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            Session: <code className="font-mono">{sessionId}</code>
          </p>
        </div>
      </div>

      <div className="mt-4 flex gap-2">
        <Link
          href="/pricing"
          className="flex-1 rounded-lg border border-border bg-card px-4 py-2 text-center text-sm font-medium hover:bg-secondary"
        >
          Huỷ
        </Link>
        <Link
          href={`/billing/success?session_id=${sessionId}&vietqr=1`}
          className="flex-1 rounded-lg bg-primary px-4 py-2 text-center text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Tôi đã thanh toán
        </Link>
      </div>
    </main>
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}