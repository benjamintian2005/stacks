import { unstable_cache } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { loadSeason, searchGames, type LoadSeason } from '@/lib/suggest/games';
import type { Suggestion } from '@/lib/suggest/types';

const HOUR = 3600;

/** ESPN is asked once an hour at most for a season, and hardly ever again once the season is history. */
const loadSeasonCached: LoadSeason = (request) => {
  const isOver = request.season < new Date().getFullYear() - 1;
  return unstable_cache(loadSeason, ['espn-season-1'], { revalidate: isOver ? 24 * 30 * HOUR : HOUR })(request);
};

export async function GET(request: NextRequest): Promise<NextResponse<Suggestion[] | { error: string }>> {
  if (!(await getCurrentUserId())) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120);
  // The user's own calendar day, for "last night".
  const today = request.nextUrl.searchParams.get('today') ?? '';
  if (query.length < 3 || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return NextResponse.json([]);

  try {
    return NextResponse.json(await searchGames(query, today, loadSeasonCached));
  } catch (error) {
    console.warn('Game lookup failed:', error);
    return NextResponse.json({ error: 'Lookup is unavailable' }, { status: 502 });
  }
}
