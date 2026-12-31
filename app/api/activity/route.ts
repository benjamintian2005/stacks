import { NextResponse } from 'next/server';
import { getActiveUserId } from '@/lib/auth';
import { countNew } from '@/lib/notifications';

/** How much is new, for the number in the menu. */
export async function GET() {
  const userId = await getActiveUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ count: await countNew(userId) });
}
