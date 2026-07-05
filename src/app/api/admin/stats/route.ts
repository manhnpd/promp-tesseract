import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin';
import { getAdminStats } from '@/lib/admin-queries';

export const runtime = 'nodejs';

export async function GET() {
  try {
    await requireAdmin();
  } catch {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  }
  try {
    const stats = await getAdminStats();
    return NextResponse.json({ stats });
  } catch (err) {
    return NextResponse.json(
      { error: 'failed', message: err instanceof Error ? err.message : 'unknown' },
      { status: 500 },
    );
  }
}
