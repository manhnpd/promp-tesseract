'use client';

import { useEffect, useRef, useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Loader2, QrCode, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface Props {
  listingId: number;
  priceCents: number;
  currency: string;
}

function formatPrice(cents: number, currency: string): string {
  const amount = cents / 100;
  if (currency === 'vnd') return `${amount.toLocaleString('vi-VN')}₫`;
  return `$${amount.toFixed(2)}`;
}

type ModalState = 'closed' | 'loading' | 'waiting' | 'succeeded' | 'failed';

const POLL_INTERVAL_MS = 3_000;
const POLL_TIMEOUT_MS = 5 * 60_000; // 5 minutes

export function SePayButton({ listingId, priceCents, currency }: Props) {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [modal, setModal] = useState<ModalState>('closed');
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const pollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const tooSmall = currency === 'vnd' && priceCents < 100_000;

  function cleanupPolling() {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    if (pollTimeoutRef.current) {
      clearTimeout(pollTimeoutRef.current);
      pollTimeoutRef.current = null;
    }
  }

  function closeModal() {
    cleanupPolling();
    setModal('closed');
    setQrCodeUrl(null);
    setCheckoutUrl(null);
  }

  function startPolling(orderId: string) {
    const startedAt = Date.now();
    pollIntervalRef.current = setInterval(async () => {
      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        cleanupPolling();
        setModal('failed');
        return;
      }
      try {
        const res = await fetch(`/api/payment/sepay/status/${encodeURIComponent(orderId)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const body = (await res.json()) as { status: string };
        if (body.status === 'succeeded') {
          cleanupPolling();
          setModal('succeeded');
          // Redirect to listing after a short celebration
          window.setTimeout(() => {
            closeModal();
            router.push(`/marketplace/${listingId}?sepay=success`);
            router.refresh();
          }, 1500);
        } else if (body.status === 'failed' || body.status === 'refunded') {
          cleanupPolling();
          setModal('failed');
        }
      } catch {
        /* network blip — keep polling */
      }
    }, POLL_INTERVAL_MS);
  }

  async function pay() {
    setModal('loading');
    try {
      const res = await fetch('/api/payment/sepay/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listingId }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          toast.warning('Vui lòng đăng nhập', 'Đăng nhập trước khi mua');
          router.push(`/login?next=/marketplace/${listingId}`);
          setModal('closed');
          return;
        }
        if (res.status === 503) {
          toast.error('SePay chưa cấu hình', 'Liên hệ admin để bật.');
          setModal('closed');
          return;
        }
        throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
      }

      setQrCodeUrl(body.qrCodeUrl ?? null);
      setCheckoutUrl(body.checkoutUrl);
      setModal('waiting');
      startPolling(body.orderId);
    } catch (err) {
      toast.error('Không thể tạo thanh toán SePay', err instanceof Error ? err.message : 'Lỗi');
      setModal('closed');
    }
  }

  // Cleanup on unmount
  useEffect(() => {
    return () => cleanupPolling();
  }, []);

  if (currency !== 'vnd') return null;

  return (
    <>
      <button
        type="button"
        onClick={pay}
        disabled={tooSmall}
        title={tooSmall ? 'SePay yêu cầu tối thiểu 1.000 VND' : 'Thanh toán qua SePay (chuyển khoản ngân hàng VN)'}
        className="inline-flex h-12 items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-6 text-base font-semibold text-sky-700 shadow-sm transition hover:bg-sky-500/20 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 dark:text-sky-300"
      >
        <QrCode className="h-4 w-4" />
        SePay · {formatPrice(priceCents, currency)}
      </button>

      <Modal
        open={modal !== 'closed'}
        onClose={closeModal}
        title={
          modal === 'loading' ? 'Đang tạo thanh toán…'
            : modal === 'waiting' ? 'Quét QR để thanh toán'
            : modal === 'succeeded' ? 'Thanh toán thành công!'
            : modal === 'failed' ? 'Thanh toán thất bại'
            : 'Thanh toán'
        }
        size="md"
      >
        {modal === 'loading' ? (
          <div className="flex flex-col items-center gap-4 py-8">
            <Loader2 className="h-10 w-10 animate-spin text-sky-500" />
            <p className="text-sm text-muted-foreground">Đang kết nối SePay…</p>
          </div>
        ) : null}

        {modal === 'waiting' ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-sky-500/40 bg-sky-500/5 p-4">
              <p className="text-sm text-foreground">
                Chuyển khoản <strong>{formatPrice(priceCents, currency)}</strong> qua QR / link SePay bên dưới.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Sau khi chuyển xong, hệ thống tự động xác nhận trong vài giây. Trang này sẽ tự cập nhật.
              </p>
            </div>

            {qrCodeUrl ? (
              <div className="flex justify-center rounded-lg border border-border bg-card p-4">
                <Image
                  src={qrCodeUrl}
                  alt="SePay QR code"
                  className="h-48 w-48"
                  width={192}
                  height={192}
                  unoptimized
                />
              </div>
            ) : null}

            {checkoutUrl ? (
              <a
                href={checkoutUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-lg border border-sky-500/30 bg-sky-500/5 px-4 py-3 text-center text-sm font-medium text-sky-700 transition hover:bg-sky-500/15 dark:text-sky-300"
              >
                Hoặc mở trang thanh toán SePay →
              </a>
            ) : null}

            <div className={cn(
              'flex items-center justify-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-sm',
            )}>
              <Clock className="h-4 w-4 animate-pulse text-sky-500" />
              <span className="text-muted-foreground">Đang chờ xác nhận từ ngân hàng…</span>
            </div>

            <div className="flex justify-end">
              <Button variant="outline" size="sm" onClick={closeModal}>
                Đóng
              </Button>
            </div>
          </div>
        ) : null}

        {modal === 'succeeded' ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <CheckCircle2 className="h-14 w-14 text-emerald-500" />
            <p className="text-sm font-medium">Đã nhận thanh toán. Đang chuyển hướng…</p>
          </div>
        ) : null}

        {modal === 'failed' ? (
          <div className="flex flex-col items-center gap-3 py-6">
            <XCircle className="h-14 w-14 text-red-500" />
            <p className="text-sm">Không nhận được thanh toán. Có thể bạn đã huỷ hoặc số tiền không khớp.</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={closeModal}>
                Đóng
              </Button>
              <Button size="sm" onClick={pay}>
                Thử lại
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}