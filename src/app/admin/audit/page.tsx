import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminShell } from '@/components/admin/AdminShell';
import { dataGetUser } from '@/lib/data';
import { listAudit } from '@/lib/audit';

export const metadata = { title: 'Admin · Audit Log' };

export default async function AdminAuditPage() {
  return (
    <AdminGuard>
      <AuditInner />
    </AdminGuard>
  );
}

async function AuditInner() {
  const user = await dataGetUser();
  if (!user) return null;
  const entries = await listAudit(200);
  return (
    <AdminShell
      me={{ id: user.id, email: user.email, name: user.name }}
      active="audit"
    >
      <h2 className="mb-3 text-xl font-bold">Audit log</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        Các hành động admin và thao tác quan trọng được ghi lại để truy vết.
      </p>
      <div className="space-y-2">
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có log nào.</p>
        ) : (
          entries.map((e) => (
            <div
              key={e.id}
              className="rounded-lg border border-border bg-card/50 p-3 text-sm"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs">{e.action}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(e.created_at).toLocaleString('vi-VN')}
                </span>
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                <span>by </span>
                <span className="font-mono">{e.actor_email}</span>
                <span> · {e.target_type}#{e.target_id}</span>
                {e.ip ? <span> · ip={e.ip}</span> : null}
              </div>
              {e.metadata ? (
                <pre className="mt-1 overflow-x-auto rounded bg-secondary/40 p-2 text-[10px]">
                  {JSON.stringify(e.metadata)}
                </pre>
              ) : null}
            </div>
          ))
        )}
      </div>
    </AdminShell>
  );
}
