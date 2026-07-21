'use client';

import { useEffect } from 'react';
import { captureClient } from '@/lib/observability-client';

/** Capture one pricing-page visit after the page hydrates in the browser. */
export function PricingVisitBeacon() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    captureClient('pricing_visit', { source: 'pricing_page' });
  }, []);

  return null;
}
