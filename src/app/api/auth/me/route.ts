import { NextResponse } from 'next/server';
import { dataGetUser } from '@/lib/data';
import { isAdminUser } from '@/lib/admin';
import { getUserPlan } from '@/lib/subscriptions';

export const runtime = 'nodejs';

export async function GET() {
  const user = await dataGetUser();
  if (!user) return NextResponse.json({ user: null });
  const [isAdmin, plan] = await Promise.all([
    isAdminUser(user),
    getUserPlan(Number(user.id)),
  ]);
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin,
      plan,
    },
  });
}
