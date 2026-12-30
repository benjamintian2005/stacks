import { NextResponse } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { countNew } from '@/lib/notifications';

/** How much is new, for the number in the menu. */
export async function GET() {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ count: await countNew(userId) });
}
