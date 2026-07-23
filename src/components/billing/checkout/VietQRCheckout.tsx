'use client';

/**
 * VietQRCheckout — wraps the existing <VietQrContent /> for use inside the
 * unified /billing/checkout shell.
 *
 * Page chrome (Header/Footer) is added by the page-level checkout/page.tsx
 * Server Component, NOT here — Header imports `next/headers` and cannot
 * cross the 'use client' boundary. VietQRCheckout is purely the QR flow.
 *
 * URL contract: reads ?plan= and ?session_id= from useSearchParams().
 * If session_id is missing (e.g. user navigated directly to
 * /billing/checkout?provider=vietqr&plan=pro without going through
 * /pricing first), this component POSTs /api/billing/vietqr-checkout to
 * create the session, then router.replace()'s to the same URL with the
 * new session_id appended.
 */

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { VietQrContent } from '@/app/billing/vietqr-pay/VietQrContent';

function VietQRCheckoutInner() {
  const router = useRouter();
  const search = useSearchParams();
  const sessionId = search.get('session_id');
  const plan = search.get('plan') ?? 'pro';
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    if (sessionId) {
      setBootstrapped(true);
      return;
    }
    // No session_id yet — create one via the vietqr-checkout endpoint,
    // then redirect to the same URL with session_id appended.
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/billing/vietqr-checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ plan }),
        });
        if (!res.ok) {
          setBootstrapped(true); // fall through and let VietQrContent show its own error
          return;
        }
        const body = (await res.json()) as { sessionId?: string };
        if (cancelled || !body.sessionId) return;
        const url = new URL(window.location.href);
        url.searchParams.set('session_id', body.sessionId);
        router.replace(url.pathname + url.search);
      } catch {
        if (!cancelled) setBootstrapped(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, plan, router]);

  if (!sessionId) {
    return bootstrapped ? <VietQrContent /> : null;
  }
  return <VietQrContent />;
}

export function VietQRCheckout() {
  return (
    <Suspense fallback={null}>
      <VietQRCheckoutInner />
    </Suspense>
  );
}
