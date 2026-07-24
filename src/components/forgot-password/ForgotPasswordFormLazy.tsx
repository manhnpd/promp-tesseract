'use client';

import nextDynamic from 'next/dynamic';
import type { ComponentProps } from 'react';

/**
 * Client-only lazy boundary for the forgot-password form.
 *
 * ForgotPasswordForm is 119 lines with email state + fetch /
 * csrf headers + lucide-react icons + the Card/Button primitives. It's
 * the *only* interactive thing on /forgot-password, so wrapping it
 * lets the marketing header / footer render immediately while the form
 * chunk downloads.
 *
 * This is a `'use client'` file — no shadow trap with the route's
 * segment config (the page itself has no `export const dynamic`).
 */
const ForgotPasswordForm = nextDynamic(
  () =>
    import('@/components/auth/ForgotPasswordForm').then(
      (m) => m.ForgotPasswordForm,
    ),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto w-full max-w-md space-y-3 p-6 sm:p-8">
        <div className="mx-auto h-10 w-10 animate-pulse rounded-xl bg-secondary/40" />
        <div className="mx-auto h-6 w-44 animate-pulse rounded bg-secondary/40" />
        <div className="h-10 animate-pulse rounded-lg bg-secondary/30" />
        <div className="h-10 animate-pulse rounded-lg bg-secondary/40" />
      </div>
    ),
  },
);

export function ForgotPasswordFormLazy(
  // Props are reserved for forward-compatibility; the component currently
  // takes no arguments but a future `emailHint` may flow through here.
  _props?: ComponentProps<typeof ForgotPasswordForm>,
) {
  return <ForgotPasswordForm />;
}
