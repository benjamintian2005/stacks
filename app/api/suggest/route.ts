import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { searchThings } from '@/lib/things';
import { searchHistory } from '@/lib/suggest/history';
import type { Suggestion } from '@/lib/suggest/types';
import { searchWorldCup } from '@/lib/suggest/world-cup';

/** Instant suggestions from our own data. The browser asks Wikipedia and OpenStreetMap itself. */
export async function GET(request: NextRequest): Promise<NextResponse<Suggestion[] | { error: string }>> {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120);
  if (query.length < 3) return NextResponse.json([]);

  const [past, things] = await Promise.all([
    getDb().experience.findMany({
      where: { userId },
      distinct: ['title'],
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { title: true, category: true, catalogKey: true, location: true },
    }),
    searchThings(query, 4),
  ]);
  // Whatever anybody logged before is found again under the same identity, so ratings add up.
  const others = things.map(({ thing, score }): Suggestion => ({
    key: thing.key,
    title: thing.title,
    detail: thing.detail || 'Rated on Stacks',
    category: thing.category,
    date: thing.date ?? undefined,
    location: thing.location ?? undefined,
    source: 'others',
    // Ahead of namesakes nobody here has logged, so that people end up on the same page.
    score: score + 0.05,
  }));
  return NextResponse.json([...others, ...searchHistory(query, past), ...searchWorldCup(query)]);
}
