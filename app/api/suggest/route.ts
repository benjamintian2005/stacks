import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { today } from '@/lib/dates';
import { activityByKey, searchActivities } from '@/lib/suggest/activities';
import { searchHistory } from '@/lib/suggest/history';
import { parseQuery } from '@/lib/suggest/query';
import { placeLabel } from '@/lib/suggest/text';
import type { Suggestion } from '@/lib/suggest/types';
import { isActivity } from '@/lib/suggest/verbs';
import { searchWorldCup } from '@/lib/suggest/world-cup';
import { averages, isStackable, searchThings } from '@/lib/things';

/** Instant suggestions from our own data. The browser asks Wikipedia and OpenStreetMap itself. */
export async function GET(request: NextRequest): Promise<NextResponse<Suggestion[] | { error: string }>> {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const query = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 120);
  if (query.length < 3) return NextResponse.json([]);

  const parsed = parseQuery(query, today());
  const place = parsed.place ? placeLabel(parsed.place) : undefined;
  const [past, things] = await Promise.all([
    getDb().experience.findMany({
      where: { userId },
      distinct: ['title'],
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: { title: true, verb: true, category: true, catalogKey: true, location: true },
    }),
    searchThings(query, 4),
  ]);
  const stackable = things.filter(({ thing }) => isStackable(thing));
  const counts = await averages(stackable.map(({ thing }) => thing.key));

  // Whatever anybody did before is found again under the same identity, so that people meet there.
  const others = stackable.map(({ thing, score }): Suggestion => {
    const people = counts.get(thing.key)?.people ?? 0;
    return {
      key: thing.key,
      title: thing.title,
      verb: thing.verb ?? activityByKey(thing.key)?.verb,
      detail: [people === 1 ? '1 person did this' : people > 1 && `${people} people did this`, thing.detail].filter(Boolean).join(' · '),
      category: thing.category,
      date: thing.date ?? undefined,
      // A mountain is where it is; skydiving is wherever they went.
      location: isActivity(thing.key) ? place : (thing.location ?? undefined),
      source: 'others',
      // Ahead of namesakes nobody here has stacked, and of our own list.
      score: score + 0.07,
    };
  });
  return NextResponse.json([...others, ...searchActivities(parsed), ...searchHistory(query, past), ...searchWorldCup(query)]);
}
