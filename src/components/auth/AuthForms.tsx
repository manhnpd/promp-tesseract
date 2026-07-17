'use client';

import { useState, useId, useEffect } from 'react';
import { getCsrfHeaders } from '@/lib/client/csrf';
import { useT } from '@/lib/i18n';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  ArrowRight,
  Info,
} from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { cn } from '@/lib/utils';

const PWD_MIN = 8;

interface FieldError {
  email?: string;
  password?: string;
  form?: string;
}

/** Provider availability — sourced server-side so unconfigured buttons
 *  are visibly disabled (instead of 503-failing on click). */
export type OAuthProviders = {
  google: boolean;
  github: boolean;
};

interface Props {
  /** Initial mode controlled by route — /login → 'login', /signup → 'signup' */
  initialMode?: 'login' | 'signup';
  /** Which OAuth providers are configured. Unconfigured ones render disabled. */
  providers?: OAuthProviders;
}

/** Maps the OAuth callback `?error=` value to a friendly Vietnamese message.
 *  Mirror of error codes that `/api/auth/oauth/[provider]/callback/route.ts`
 *  may emit when redirecting back to the login page. */
function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  // Strip any "oauth_" prefix duplicates or query noise.
  const c = code.replace(/^oauth_/, '').trim();
  switch (c) {
    case 'access_denied':
      return 'Bạn đã huỷ quyền truy cập trên cổng OAuth. Vui lòng thử lại hoặc dùng email + mật khẩu.';
    case 'state_mismatch':
      return 'Phiên OAuth không hợp lệ (state mismatch). Vui lòng thử lại — phiên có thể đã hết hạn.';
    case 'exchange_failed':
      return 'Không trao đổi được token với cổng OAuth. Vui lòng thử lại hoặc liên hệ admin.';
    case 'no_email':
      return 'Tài khoản OAuth chưa xác minh email. Vui lòng verify trên cổng provider trước.';
    case 'missing_params':
      return 'Callback thiếu tham số. Vui lòng thử lại từ đầu.';
    case 'not_configured':
      return 'Cổng OAuth chưa được cấu hình trên production. Liên hệ admin để bật.';
    default:
      return `Đăng nhập OAuth thất bại (${code}). Vui lòng thử lại.`;
  }
}

/**
 * Auth form with internal tab toggle between login and signup.
 * URL controls initial mode (preserves deep links + back button),
 * but user can switch tabs without navigating.
 */
export function AuthForm({ initialMode = 'login', providers }: Props) {
  const { t } = useT();
  const router = useRouter();
  const search = useSearchParams();
  // Default after auth: signup -> onboard flow (?), login -> dashboard
  const onboardFlag = search.get('onboard') === '1';
  const defaultNext = onboardFlag
    ? '/?onboard=1&example=viết+bài+blog+1500+từ+về+AI+cho+doanh+nghiệp+SME+Việt+Nam&autorun=1'
    : '/dashboard';
  const nextRaw = search.get('next') ?? defaultNext;
  const next =
    nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : defaultNext;

  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldError & { name?: string }>({});
  const [loading, setLoading] = useState(false);
  const [remember, setRemember] = useState(false);
  /** Tracks which OAuth button was clicked — guards against double-click. */
  const [pendingProvider, setPendingProvider] = useState<'google' | 'github' | null>(null);

  // Surface OAuth callback errors that the `/[provider]/callback` route
  // attached as ?error=. We read them once per render and clear the URL
  // so refresh doesn't keep showing them.
  const callbackError = oauthErrorMessage(search.get('error'));
  useEffect(() => {
    if (callbackError && search.get('error')) {
      // Replace URL without the `error=` param so the back button doesn't
      // replay the same toast.
      const params = new URLSearchParams(search.toString());
      params.delete('error');
      const qs = params.toString();
      router.replace(`/login${qs ? `?${qs}` : ''}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();
  const formErrorId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const nameErrorId = useId();

  const isLogin = mode === 'login';
  const pwdStrength = getPasswordStrength(password);

  // Restore remembered email
  useEffect(() => {
    try {
      const remembered = window.localStorage.getItem('remember_email');
      if (remembered) {
        setEmail(remembered);
        setRemember(true);
      }
    } catch {
      /* localStorage unavailable */
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      const endpoint = isLogin ? '/api/auth/login' : '/api/auth/signup';
      const body = isLogin
        ? { email, password }
        : { email, password, name };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        const field = String(data?.field ?? '') as keyof FieldError | 'name';
        const msg = data?.message ?? (isLogin ? 'Email hoặc mật khẩu không đúng.' : 'Đăng ký thất bại.');
        if (field === 'email' || field === 'password' || field === 'name') {
          setErrors({ [field]: msg } as FieldError & { name?: string });
        } else {
          setErrors({ form: msg });
        }
        return;
      }
      try {
        if (remember) window.localStorage.setItem('remember_email', email);
        else window.localStorage.removeItem('remember_email');
      } catch {
        /* localStorage unavailable */
      }
      // M1 (onboarding): on signup, plant the intent flag so the
      // OnboardingTour auto-fires the first time the new user lands on
      // /. Logins don't re-trigger (the storage key is set only on
      // successful signup) — a returning user is taken straight to next.
      if (!isLogin) {
        try {
          window.localStorage.setItem('pt_intent_onboard_v1', '1');
        } catch {
          /* localStorage unavailable */
        }
      }
      // Include ?onboard=1 in the redirect so even users who block
      // localStorage still see the tour on first visit.
      const dest = isLogin ? next : `${next}${next.includes('?') ? '&' : '?'}onboard=1`;
      router.push(dest);
      router.refresh();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Lỗi kết nối. Vui lòng thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }

  const hasError = (field: keyof FieldError | 'name') => !!errors[field];

  return (
    <Card className="glass glass-tint-soft w-full animate-fade-up p-5 motion-reduce:animate-none sm:p-8">
      {/* Header */}
      <div className="mb-6 text-center">
        <h1 className="text-balance text-2xl font-bold tracking-tight">
          {isLogin ? 'Chào mừng trở lại!' : 'Tạo tài khoản miễn phí'}
        </h1>
        <p className="mt-2 text-balance text-sm text-muted-foreground">
          {isLogin
            ? 'Đăng nhập để tiếp tục với các gợi ý, Kỹ năng và Gói của bạn.'
            : 'Tạo tài khoản để lưu prompt, đăng công khai và Batch Enhance.'}
        </p>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Chọn chế độ đăng nhập"
        className="glass glass-sm mb-6 grid grid-cols-2 rounded-xl ring-1 ring-inset ring-white/30 dark:ring-white/10"
      >
        <TabButton active={isLogin} onClick={() => setMode('login')} href="/login">
          Đăng nhập
        </TabButton>
        <TabButton active={!isLogin} onClick={() => setMode('signup')} href="/signup">
          Đăng ký
        </TabButton>
      </div>

      {/* Form */}
      <form
        onSubmit={submit}
        className="space-y-4"
        aria-busy={loading}
        aria-describedby={errors.form ? formErrorId : undefined}
        noValidate
      >
        {!isLogin && (
          <Field
            label="Tên hiển thị (tuỳ chọn)"
            htmlFor={nameId}
            error={errors.name}
            errorId={nameErrorId}
          >
            <input
              id={nameId}
              type="text"
              name="name"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={loading}
              placeholder="Nguyễn Văn A"
              className={inputClass(hasError('name'))}
            />
          </Field>
        )}

        <Field
          label="E-mail"
          htmlFor={emailId}
          error={errors.email}
          errorId={emailErrorId}
        >
          <input
            id={emailId}
            type="email"
            name="email"
            autoComplete="email"
            inputMode="email"
            spellCheck={false}
            autoFocus
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            aria-invalid={hasError('email')}
            aria-describedby={hasError('email') ? emailErrorId : undefined}
            placeholder="you@example.com"
            className={inputClass(hasError('email'))}
          />
        </Field>

        <Field
          label="Mật khẩu"
          htmlFor={passwordId}
          error={errors.password}
          errorId={passwordErrorId}
          hint={
            !isLogin && password.length > 0 ? (
              <StrengthMeter score={pwdStrength.score} label={pwdStrength.label} />
            ) : null
          }
        >
          <div className="relative">
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              required
              minLength={PWD_MIN}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              aria-invalid={hasError('password')}
              aria-describedby={
                hasError('password') ? passwordErrorId : undefined
              }
              placeholder={isLogin ? '••••••••' : 'Ít nhất 8 ký tự'}
              className={inputClass(hasError('password'), 'pr-11')}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 touch-manipulation"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </Field>

        {isLogin ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <input
                type="checkbox"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
                className="h-4 w-4 cursor-pointer rounded border-input text-primary accent-primary focus:ring-2 focus:ring-primary/30 touch-manipulation"
              />
              <span className="text-muted-foreground">Ghi nhớ email</span>
            </label>
            <Link
              href="/forgot-password"
              className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1 touch-manipulation"
            >
              Quên mật khẩu?
            </Link>
          </div>
        ) : null}

        {errors.form ? (
          <div
            id={formErrorId}
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errors.form}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full touch-manipulation border-0 bg-gradient-to-r from-violet-600 via-fuchsia-500 to-orange-400 text-white shadow-md transition-all hover:from-violet-700 hover:via-fuchsia-600 hover:to-orange-500 hover:shadow-lg active:scale-[0.98] motion-reduce:active:scale-100"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
              <span>{isLogin ? 'Đang đăng nhập…' : 'Đang tạo tài khoản…'}</span>
            </>
          ) : (
            <>
              <span>{isLogin ? 'Đăng nhập' : 'Đăng ký'}</span>
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      {/* Divider */}
      <div className="my-5 flex items-center" aria-hidden="true">
        <div className="flex-1 border-t border-border" />
        <span className="bg-card px-3 text-xs uppercase tracking-wider text-muted-foreground">
          Hoặc
        </span>
        <div className="flex-1 border-t border-border" />
      </div>

      {/* Callback error banner — surfaces errors that /api/auth/oauth/[provider]/callback
          redirected back with (e.g. user denied consent, state mismatch). */}
      {callbackError && !errors.form ? (
        <div
          id={formErrorId}
          role="alert"
          aria-live="polite"
          className="mt-5 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{callbackError}</span>
        </div>
      ) : null}

      {/* "Both providers unconfigured" info — tells the user that OAuth is
          intentionally offline until admin sets env vars. */}
      {providers && !providers.google && !providers.github ? (
        <div
          role="status"
          className="mt-5 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300"
        >
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <p>
            Đăng nhập Google/GitHub đang tạm ngưng. Vui lòng dùng email + mật khẩu hoặc liên hệ admin.
          </p>
        </div>
      ) : null}

      {/* OAuth */}
      <div className="mt-5 space-y-2">
        <OAuthButton
          provider="google"
          enabled={providers?.google !== false}
          pending={pendingProvider === 'google'}
          onPending={setPendingProvider}
        >
          Đăng {isLogin ? 'nhập' : 'ký'} bằng Google
        </OAuthButton>
        <OAuthButton
          provider="github"
          enabled={providers?.github !== false}
          pending={pendingProvider === 'github'}
          onPending={setPendingProvider}
        >
          Đăng {isLogin ? 'nhập' : 'ký'} bằng GitHub
        </OAuthButton>
      </div>

      {/* Footer */}
      <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
        Miễn phí vĩnh viễn · 30 gợi ý/ngày · Không cần thẻ.
        <br />
        Bằng cách tiếp tục, bạn đồng ý với{' '}
        <Link
          href="/terms"
          className="underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded touch-manipulation"
        >
          Điều khoản
        </Link>{' '}
        và{' '}
        <Link
          href="/privacy"
          className="underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded touch-manipulation"
        >
          Chính sách Bảo mật
        </Link>{' '}
        của chúng tôi.
      </p>
    </Card>
  );
}

/* ====================================================================== */
/*  Subcomponents                                                          */
/* ====================================================================== */

function TabButton({
  active,
  onClick,
  href,
  children,
}: {
  active: boolean;
  onClick: () => void;
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      role="tab"
      aria-selected={active}
      onClick={(e) => {
        // Don't navigate on click — just toggle state
        e.preventDefault();
        onClick();
      }}
      className={cn(
        'inline-flex h-9 items-center justify-center rounded-lg text-sm font-medium transition-all touch-manipulation',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        active
          ? 'bg-card text-foreground shadow-sm'
          : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {children}
    </Link>
  );
}

function Field({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  errorId?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-medium text-foreground"
      >
        {label}
      </label>
      {children}
      {hint && !error ? <div className="pt-1.5">{hint}</div> : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          aria-live="polite"
          className="flex items-start gap-1.5 pt-1 text-xs text-destructive"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function OAuthButton({
  provider,
  children,
  enabled = true,
  pending = false,
  onPending,
}: {
  provider: 'google' | 'github';
  children: React.ReactNode;
  /** If false, renders as disabled with a "chưa được cấu hình" tooltip. */
  enabled?: boolean;
  /** If true, replaces the icon with a spinner and disables the link. */
  pending?: boolean;
  /** Caller wires this so only the active provider shows pending.
   *  The provider value is unused in the body — we only need the set
   *  effect to flip the button into pending state. */
  onPending?: (_p: 'google' | 'github' | null) => void;
}) {
  const label = provider === 'google' ? 'Google' : 'GitHub';

  if (!enabled) {
    return (
      <button
        type="button"
        disabled
        aria-disabled="true"
        title={`${label} chưa được cấu hình. Thêm ${provider.toUpperCase()}_CLIENT_ID + ${provider.toUpperCase()}_CLIENT_SECRET vào Vercel env.`}
        className="glass glass-sm inline-flex h-11 w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-lg text-sm font-medium text-muted-foreground opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 touch-manipulation"
      >
        {provider === 'google' ? (
          <GoogleIcon className="h-4 w-4 grayscale" />
        ) : (
          <GitHubIcon className="h-4 w-4 grayscale" />
        )}
        <span>{children}</span>
        <span className="ml-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] uppercase tracking-wide">
          Chưa bật
        </span>
      </button>
    );
  }

  return (
    <a
      href={`/api/auth/oauth/${provider}`}
      onClick={(e) => {
        // Guard against double-clicks; the link does a full nav so we also
        // flip the surrounding buttons into pending state.
        if (pending || onPending === undefined) return;
        // Allow modifier-click (open in new tab) to bypass the spinner.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        onPending(provider);
        window.location.href = `/api/auth/oauth/${provider}`;
      }}
      aria-busy={pending ? 'true' : undefined}
      className={cn(
        'glass glass-sm inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-lg text-sm font-medium text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-[0.98] touch-manipulation motion-reduce:active:scale-100',
        pending
          ? 'pointer-events-none opacity-70'
          : 'hover:bg-white/40 dark:hover:bg-white/10',
      )}
    >
      {pending ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      ) : provider === 'google' ? (
        <GoogleIcon className="h-4 w-4" />
      ) : (
        <GitHubIcon className="h-4 w-4" />
      )}
      <span>{pending ? 'Đang chuyển đến ' + label + '…' : children}</span>
    </a>
  );
}

function StrengthMeter({
  score,
  label,
}: {
  score: number;
  label: string;
}) {
  const colors = [
    'bg-destructive',
    'bg-destructive',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-emerald-500',
  ];
  return (
    <div
      className="flex items-center gap-2"
      aria-label={`Độ mạnh mật khẩu: ${label}`}
    >
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors',
              i < score ? colors[score] : 'bg-secondary',
            )}
          />
        ))}
      </div>
      <span
        className={cn(
          'text-xs',
          score >= 3
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
    </div>
  );
}

function getPasswordStrength(pwd: string): { score: number; label: string } {
  if (pwd.length === 0) return { score: 0, label: '' };
  let score = 0;
  if (pwd.length >= PWD_MIN) score += 1;
  if (pwd.length >= 12) score += 1;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score += 1;
  if (/\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score += 1;
  const labels = ['Yếu', 'Yếu', 'Trung bình', 'Mạnh', 'Rất mạnh'];
  return { score, label: labels[score] };
}

function inputClass(hasError: boolean, extra = ''): string {
  return cn(
    'h-11 w-full rounded-lg border bg-background px-3 text-sm transition-colors',
    'placeholder:text-muted-foreground/70',
    'hover:border-foreground/30',
    'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
    'disabled:opacity-60 disabled:cursor-not-allowed',
    'touch-manipulation',
    hasError &&
      'border-destructive hover:border-destructive focus:border-destructive focus:ring-destructive/30',
    extra,
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
    >
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.87-1.54-3.87-1.54-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.76 2.69 1.25 3.34.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.08-.12-.29-.51-1.45.11-3.02 0 0 .97-.31 3.17 1.18.92-.26 1.91-.39 2.89-.39s1.97.13 2.89.39c2.2-1.49 3.17-1.18 3.17-1.18.62 1.57.23 2.73.11 3.02.74.8 1.18 1.83 1.18 3.08 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.05.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.55C20.71 21.39 24 17.08 24 12c0-6.35-5.15-11.5-11.5-11.5z" />
    </svg>
  );
}

/* ====================================================================== */
/*  Legacy exports — kept so login/page.tsx and signup/page.tsx that      */
/*  import LoginForm / SignupForm keep building. Re-export the new       */
/*  component under those names so route files don't need edits.          */
/* ====================================================================== */

export function LoginForm() {
  return <AuthForm initialMode="login" />;
}

export function SignupForm() {
  return <AuthForm initialMode="signup" />;
}