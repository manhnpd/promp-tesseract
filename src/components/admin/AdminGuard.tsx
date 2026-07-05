import { redirect } from 'next/navigation';
import { isAdminUser } from '@/lib/admin';
import { dataGetUser } from '@/lib/data';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';

/** Wraps admin pages — redirects non-admins to /login or shows ForbiddenView. */
export async function AdminGuard({ children }: { children: React.ReactNode }) {
  const user = await dataGetUser();
  if (!user) redirect('/login?next=/admin');
  if (!(await isAdminUser(user))) {
    return <ForbiddenView email={user.email} />;
  }
  return <>{children}</>;
}

function ForbiddenView({ email }: { email: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 py-16 text-center">
      <ShieldAlert className="h-12 w-12 text-amber-500" />
      <h1 className="mt-4 text-2xl font-bold">Không có quyền truy cập</h1>
      <p className="mt-2 text-muted-foreground">
        Email <strong>{email}</strong> không có quyền admin.
      </p>
      <p className="mt-2 text-xs text-muted-foreground">
        Thêm email vào biến môi trường <code>ADMIN_EMAILS</code> để cấp quyền.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-6 font-medium text-primary-foreground hover:bg-primary/90"
      >
        ← Về trang chủ
      </Link>
    </div>
  );
}
