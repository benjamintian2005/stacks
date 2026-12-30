import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { searchPeople } from '@/lib/search';

/** People to mention, while someone types their name. */
export async function GET(request: NextRequest) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 50);
  if (!query) return NextResponse.json([]);
  const people = await searchPeople(userId, query, 4);
  return NextResponse.json(people.map(({ username, displayName, avatarUrl }) => ({ username, displayName, avatarUrl })));
}
