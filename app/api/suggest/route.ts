import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { searchHistory } from '@/lib/suggest/history';
import type { Suggestion } from '@/lib/suggest/types';
import { searchWorldCup } from '@/lib/suggest/world-cup';

/** Instant suggestions from our own data. The browser asks Wikipedia and OpenStreetMap itself. */
export async function GET(request: NextRequest): Promise<NextResponse<Suggestion[] | { error: string }>> {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120);
  if (query.length < 3) return NextResponse.json([]);

  const past = await getDb().experience.findMany({
    where: { userId },
    distinct: ['title'],
    orderBy: { createdAt: 'desc' },
    take: 500,
    select: { title: true, category: true, catalogKey: true, location: true },
  });
  return NextResponse.json([...searchHistory(query, past), ...searchWorldCup(query)]);
}
