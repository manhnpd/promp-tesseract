import { NextResponse } from 'next/server';
import { dataSignOut, isSupabaseConfigured } from '@/lib/data';
import { clearLocalSession } from '@/lib/auth';

export const runtime = 'nodejs';

export async function POST() {
  if (isSupabaseConfigured()) {
    await dataSignOut();
  } else {
    await clearLocalSession();
  }
  return NextResponse.json({ ok: true });
}
