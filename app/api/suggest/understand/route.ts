import { unstable_cache } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { AI_MODELS, aiToken, askAi } from '@/lib/ai';
import { getCurrentUserId } from '@/lib/auth';
import { CATEGORIES } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { activityCalled } from '@/lib/suggest/activities';
import { MOST_CANDIDATES, type Reading } from '@/lib/suggest/reading';
import { toReading, toRequest } from '@/lib/suggest/understand';
import { isActivity, USUAL_VERB } from '@/lib/suggest/verbs';
import { isStackable, searchThings } from '@/lib/things';

const inputSchema = z.object({
  text: z.string().trim().min(3).max(120),
  today: z.iso.date(),
  candidates: z.array(z.object({ title: z.string().max(200), detail: z.string().max(300), category: z.enum(CATEGORIES) })).max(MOST_CANDIDATES),
});

/** Far more than anyone types, far less than it takes to use up the monthly credit. */
const MOST_PER_DAY = 200;
const WEEK = 7 * 24 * 3600;

async function countUse(userId: string, day: string): Promise<number> {
  const [row] = await getDb().$queryRaw<{ count: number }[]>`
    INSERT INTO "AiUse" ("userId", "day", "count") VALUES (${userId}, ${day}, 1)
    ON CONFLICT ("userId", "day") DO UPDATE SET "count" = "AiUse"."count" + 1 RETURNING "count"`;
  return row.count;
}

/** "manatee swimming" joins "swimming with manatees" if somebody did that before. */
async function underItsUsualName(reading: Reading): Promise<Reading> {
  if (reading.answer !== 'activity' || activityCalled(reading.name)) return reading;
  const [match] = await searchThings(reading.name, 1);
  if (!match || match.score < 0.9 || !isActivity(match.thing.key) || !isStackable(match.thing)) return reading;
  const { title, verb } = match.thing;
  return { ...reading, name: title, verb: verb && verb !== USUAL_VERB ? verb : reading.verb };
}

/** What did they do? Null whenever the AI can't say, and the form carries on without it. */
export async function POST(request: NextRequest): Promise<NextResponse<Reading | null | { error: string }>> {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Bad request' }, { status: 400 });
  const token = await aiToken();
  if (!token) return NextResponse.json(null);

  const { text, today, candidates } = parsed.data;
  // The same words with the same candidates mean the same for everybody, so ask only once a week.
  const read = unstable_cache(
    async () => {
      if ((await countUse(userId, new Date().toISOString().slice(0, 10))) > MOST_PER_DAY) throw new Error('Daily limit reached');
      const reading = toReading(await askAi(token, toRequest(AI_MODELS, text, today, candidates)), candidates.length);
      if (!reading) throw new Error('The answer made no sense');
      return reading;
    },
    ['understand-8', ...AI_MODELS, text.toLowerCase(), JSON.stringify(candidates)],
    { revalidate: WEEK },
  );
  try {
    return NextResponse.json(await underItsUsualName(await read()));
  } catch (error) {
    console.warn('AI lookup failed:', error);
    return NextResponse.json(null);
  }
}
