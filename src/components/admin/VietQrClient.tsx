'use client';

import { useEffect, useState } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import { useRouter } from 'next/navigation';
import {
  QrCode,
  RefreshCcw,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Copy,
} from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';

interface Payment {
  id: number;
  user_email: string;
  plan: string;
  amount_vnd: number;
  add_info: string;
  order_code: string;
  status: string;
  expires_at: string;
  created_at: string;
  confirmed_at: string | null;
}

type Filter = 'pending' | 'confirmed';

export function VietQrClient() {
  const { t } = useT();
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('pending');
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmingId, setConfirmingId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/billing/confirm-vietqr?status=${filter}`);
      const body = await res.json();
      if (!res.ok) {
        toast.error('Lỗi', body.message ?? `Lỗi ${res.status}`);
        return;
      }
      setPayments(body.payments ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function handleConfirm(p: Payment) {
    if (!confirm(`Xác nhận thanh toán cho ${p.user_email} (${p.add_info})?\n\nUser sẽ được nâng cấp lên ${p.plan.toUpperCase()} ngay lập tức.`)) {
      return;
    }
    setConfirmingId(p.id);
    try {
      const res = await fetch('/api/admin/billing/confirm-vietqr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userEmail: p.user_email,
          plan: p.plan,
          addInfo: p.add_info,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast.error('Lỗi xác nhận', body.message ?? `Lỗi ${res.status}`);
        return;
      }
      toast.success('Đã xác nhận!', body.message);
      // Reload list
      await load();
      router.refresh();
    } catch (err) {
      toast.error('Lỗi kết nối', err instanceof Error ? err.message : 'Lỗi không xác định');
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <QrCode className="h-6 w-6 text-emerald-500" aria-hidden="true" />
            VietQR Payments
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Xác nhận thủ công các giao dịch VietQR. User quét QR → chuyển khoản → admin click xác nhận.
          </p>
        </div>
        <Button
          variant="outline"
          onClick={load}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCcw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      {/* Filter tabs */}
      <div
        role="tablist"
        aria-label="Trạng thái"
        className="mb-4 inline-flex rounded-lg bg-secondary p-1"
      >
        <FilterTab active={filter === 'pending'} onClick={() => setFilter('pending')}>
          Đang chờ
          {filter === 'pending' && payments.length > 0 && (
            <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
              {payments.length}
            </span>
          )}
        </FilterTab>
        <FilterTab active={filter === 'confirmed'} onClick={() => setFilter('confirmed')}>
          Đã xác nhận
        </FilterTab>
      </div>

      {/* List */}
      {loading && payments.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">t('common.loading')</Card>
      ) : payments.length === 0 ? (
        <Card className="p-12 text-center">
          {filter === 'pending' ? (
            <>
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium">Không có payment nào đang chờ.</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Khi user click "Nâng cấp Pro" và VietQR được enable, payment sẽ xuất hiện ở đây.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Chưa có payment nào được xác nhận.</p>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <PaymentRow
              key={p.id}
              payment={p}
              onConfirm={() => handleConfirm(p)}
              confirming={confirmingId === p.id}
              copyFn={(text, label) =>
                navigator.clipboard.writeText(text).then(() => toast.success('Đã copy', label))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center justify-center rounded-md px-3 text-sm font-medium transition-all touch-manipulation',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function PaymentRow({
  payment: p,
  onConfirm,
  confirming,
  copyFn,
}: {
  payment: Payment;
  onConfirm: () => void;
  confirming: boolean;
  copyFn: (_text: string, _label: string) => Promise<void> | void;
}) {
  const expired = new Date(p.expires_at).getTime() < Date.now();
  const confirmed = p.status === 'confirmed';
  const fmtVnd = new Intl.NumberFormat('vi-VN').format(p.amount_vnd);
  const fmtDate = (s: string) =>
    new Date(s).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });

  return (
    <Card className={cn('p-4', expired && !confirmed && 'border-amber-300/50')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold uppercase',
                confirmed
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : expired
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-blue-500/15 text-blue-700 dark:text-blue-300',
              )}
            >
              {confirmed ? (
                <>
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" /> Đã xác nhận
                </>
              ) : expired ? (
                <>
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" /> Hết hạn
                </>
              ) : (
                <>
                  <Clock className="h-3 w-3" aria-hidden="true" /> Chờ CK
                </>
              )}
            </span>
            <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-bold uppercase text-primary">
              {p.plan}
            </span>
            <span className="text-base font-bold">{fmtVnd} ₫</span>
          </div>

          <div className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            <div>
              <span className="text-muted-foreground">User: </span>
              <span className="font-medium">{p.user_email}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Mã: </span>
              <button
                type="button"
                onClick={() => copyFn(p.add_info, 'Nội dung CK')}
                className="group inline-flex items-center gap-1 font-mono text-xs hover:text-primary touch-manipulation"
              >
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-700 dark:text-amber-300">
                  {p.add_info}
                </span>
                <Copy className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden="true" />
              </button>
            </div>
            <div>
              <span className="text-muted-foreground">Tạo: </span>
              <span className="text-xs">{fmtDate(p.created_at)}</span>
            </div>
            {p.confirmed_at && (
              <div>
                <span className="text-muted-foreground">Xác nhận: </span>
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  {fmtDate(p.confirmed_at)}
                </span>
              </div>
            )}
          </div>
        </div>

        {!confirmed && (
          <Button
            onClick={onConfirm}
            disabled={confirming}
            className="gap-2"
          >
            {confirming ? (
              <>
                <RefreshCcw className="h-4 w-4 animate-spin" aria-hidden="true" />
                Đang xác nhận…
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Xác nhận
              </>
            )}
          </Button>
        )}
      </div>
    </Card>
  );
}