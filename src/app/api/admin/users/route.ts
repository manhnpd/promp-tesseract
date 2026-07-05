import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { listAllUsers } from '@/lib/admin-queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const users = await listAllUsers();
    return NextResponse.json({ users });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
