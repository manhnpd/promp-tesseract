'use client';

import { useState, useId, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Sparkles,
  Loader2,
  Eye,
  EyeOff,
  AlertCircle,
  Check,
  ArrowRight,
} from 'lucide-react';
import { Button, Card } from '@/components/enhance/Select';
import { cn } from '@/lib/utils';

const PWD_MIN = 8;

interface FieldError {
  email?: string;
  password?: string;
  form?: string;
}

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldError>({});
  const [loading, setLoading] = useState(false);
  const [remember, setRemember] = useState(false);
  const router = useRouter();
  const search = useSearchParams();
  const nextRaw = search.get('next') ?? '/dashboard';
  // Validate redirect target is internal (security)
  const next =
    nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';

  // Generate stable IDs for aria-describedby
  const emailId = useId();
  const passwordId = useId();
  const formErrorId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();

  // Restore remembered email (NOT password — security)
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
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (body?.field === 'email') {
          setErrors({ email: body.message ?? 'Email không hợp lệ.' });
        } else if (body?.field === 'password') {
          setErrors({ password: body.message ?? 'Mật khẩu không đúng.' });
        } else {
          setErrors({ form: body.message ?? 'Email hoặc mật khẩu không đúng.' });
        }
        return;
      }
      try {
        if (remember) window.localStorage.setItem('remember_email', email);
        else window.localStorage.removeItem('remember_email');
      } catch {
        /* localStorage unavailable */
      }
      router.push(next);
      router.refresh();
    } catch (err) {
      setErrors({
        form: err instanceof Error ? err.message : 'Lỗi kết nối. Vui lòng thử lại.',
      });
    } finally {
      setLoading(false);
    }
  }

  const hasError = (field: keyof FieldError) => !!errors[field];

  return (
    <Card className="mx-auto w-full max-w-[460px] animate-fade-up p-8 sm:p-10 motion-reduce:animate-none">
      {/* Header */}
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-primary to-pink-500 text-primary-foreground shadow-lg"
        >
          <Sparkles className="h-6 w-6" />
        </span>
        <h1 className="text-balance text-3xl font-bold tracking-tight">
          Đăng nhập
        </h1>
        <p className="text-balance text-base text-muted-foreground">
          Lưu prompt, đồng bộ lịch sử và Batch Enhance.
        </p>
      </div>

      {/* OAuth */}
      <div className="grid grid-cols-2 gap-2">
        <OAuthButton provider="google">Google</OAuthButton>
        <OAuthButton provider="github">GitHub</OAuthButton>
      </div>

      <Divider>hoặc</Divider>

      {/* Form */}
      <form
        onSubmit={submit}
        className="space-y-4"
        aria-busy={loading}
        aria-describedby={errors.form ? formErrorId : undefined}
        noValidate
      >
        <Field
          label="Email"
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
        >
          <div className="relative">
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="current-password"
              required
              minLength={PWD_MIN}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              aria-invalid={hasError('password')}
              aria-describedby={hasError('password') ? passwordErrorId : undefined}
              placeholder="••••••••"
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-4 w-4 rounded border-input text-primary focus:ring-2 focus:ring-primary/30 focus:ring-offset-0 cursor-pointer touch-manipulation"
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

        {errors.form ? (
          <div
            id={formErrorId}
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.form}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full touch-manipulation"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Đang đăng nhập…</span>
            </>
          ) : (
            <>
              <span>Đăng nhập</span>
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Chưa có tài khoản?{' '}
        <Link
          href={`/signup${next ? `?next=${encodeURIComponent(next)}` : ''}`}
          className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1 touch-manipulation"
        >
          Đăng ký miễn phí
        </Link>
      </p>
    </Card>
  );
}

export function SignupForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<FieldError & { name?: string }>({});
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const search = useSearchParams();
  const nextRaw = search.get('next') ?? '/dashboard';
  const next =
    nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/dashboard';

  const emailId = useId();
  const passwordId = useId();
  const nameId = useId();
  const formErrorId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();
  const nameErrorId = useId();

  const pwdStrength = getPasswordStrength(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErrors({});
    setLoading(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const body = await res.json();
      if (!res.ok) {
        if (body?.field === 'email') setErrors({ email: body.message });
        else if (body?.field === 'password') setErrors({ password: body.message });
        else if (body?.field === 'name') setErrors({ name: body.message });
        else setErrors({ form: body.message ?? 'Đăng ký thất bại.' });
        return;
      }
      router.push(next);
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
    <Card className="mx-auto w-full max-w-[460px] animate-fade-up p-8 sm:p-10 motion-reduce:animate-none">
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <span
          aria-hidden="true"
          className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-primary to-pink-500 text-primary-foreground shadow-lg"
        >
          <Sparkles className="h-6 w-6" />
        </span>
        <h1 className="text-balance text-3xl font-bold tracking-tight">
          Đăng ký miễn phí
        </h1>
        <p className="text-balance text-base text-muted-foreground">
          Tạo tài khoản để lưu prompt, đăng công khai &amp; Batch Enhance.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <OAuthButton provider="google">Google</OAuthButton>
        <OAuthButton provider="github">GitHub</OAuthButton>
      </div>

      <Divider>hoặc</Divider>

      <form
        onSubmit={submit}
        className="space-y-4"
        aria-busy={loading}
        aria-describedby={errors.form ? formErrorId : undefined}
        noValidate
      >
        <Field
          label="Tên (tuỳ chọn)"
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

        <Field
          label="Email"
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
          label={`Mật khẩu (tối thiểu ${PWD_MIN} ký tự)`}
          htmlFor={passwordId}
          error={errors.password}
          errorId={passwordErrorId}
          hint={password.length > 0 ? <StrengthMeter score={pwdStrength.score} label={pwdStrength.label} /> : null}
        >
          <div className="relative">
            <input
              id={passwordId}
              type={showPassword ? 'text' : 'password'}
              name="password"
              autoComplete="new-password"
              required
              minLength={PWD_MIN}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              aria-invalid={hasError('password')}
              aria-describedby={hasError('password') ? passwordErrorId : undefined}
              placeholder="Ít nhất 8 ký tự"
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

        {errors.form ? (
          <div
            id={formErrorId}
            role="alert"
            aria-live="polite"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{errors.form}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          className="w-full touch-manipulation"
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Đang tạo tài khoản…</span>
            </>
          ) : (
            <>
              <span>Tạo tài khoản</span>
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </>
          )}
        </Button>

        <p className="text-center text-xs text-muted-foreground">
          Bằng việc đăng ký, bạn đồng ý với{' '}
          <Link href="/terms" className="underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded touch-manipulation">
            Điều khoản
          </Link>{' '}
          và{' '}
          <Link href="/privacy" className="underline hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded touch-manipulation">
            Chính sách bảo mật
          </Link>
          .
        </p>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Đã có tài khoản?{' '}
        <Link
          href="/login"
          className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 rounded px-1 touch-manipulation"
        >
          Đăng nhập
        </Link>
      </p>
    </Card>
  );
}

/* ====================================================================== */
/*  Shared subcomponents                                                  */
/* ====================================================================== */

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
      {hint && !error ? <div className="pt-1">{hint}</div> : null}
      {error ? (
        <p
          id={errorId}
          role="alert"
          aria-live="polite"
          className="flex items-start gap-1.5 pt-1 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : null}
    </div>
  );
}

function Divider({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative my-5 flex items-center" aria-hidden="true">
      <div className="flex-1 border-t border-border" />
      <span className="bg-card px-3 text-xs uppercase tracking-wider text-muted-foreground">
        {children}
      </span>
      <div className="flex-1 border-t border-border" />
    </div>
  );
}

function OAuthButton({
  provider,
  children,
}: {
  provider: 'google' | 'github';
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        // TODO: wire to /api/auth/oauth/[provider] when configured
        // For now this is a non-functional placeholder
      }}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-border bg-background text-sm font-medium transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 active:scale-[0.98] touch-manipulation motion-reduce:active:scale-100"
    >
      {provider === 'google' ? (
        <GoogleIcon className="h-4 w-4" />
      ) : (
        <GitHubIcon className="h-4 w-4" />
      )}
      <span>{children}</span>
    </button>
  );
}

function StrengthMeter({ score, label }: { score: number; label: string }) {
  // score 0..4
  const colors = [
    'bg-destructive',
    'bg-destructive',
    'bg-amber-500',
    'bg-emerald-500',
    'bg-emerald-500',
  ];
  return (
    <div className="flex items-center gap-2" aria-label={`Độ mạnh mật khẩu: ${label}`}>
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
          score >= 3 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground',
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
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.1.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.87-1.54-3.87-1.54-.52-1.32-1.27-1.67-1.27-1.67-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.02 1.76 2.69 1.25 3.34.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.18-3.08-.12-.29-.51-1.45.11-3.02 0 0 .97-.31 3.17 1.18.92-.26 1.91-.39 2.89-.39s1.97.13 2.89.39c2.2-1.49 3.17-1.18 3.17-1.18.62 1.57.23 2.73.11 3.02.74.8 1.18 1.83 1.18 3.08 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.05.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.8.55C20.71 21.39 24 17.08 24 12c0-6.35-5.15-11.5-11.5-11.5z" />
    </svg>
  );
}