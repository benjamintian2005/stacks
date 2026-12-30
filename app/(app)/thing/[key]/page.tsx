import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Picture from '@/components/Picture';
import Post from '@/components/Post';
import Score from '@/components/Score';
import { requireProfile } from '@/lib/auth';
import { CATEGORY_LABEL } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { followedBy, peopleNear } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { REACTION_LABEL, REACTIONS, type Reaction } from '@/lib/ranking';
import { logHref, suggestionFromParams, thingHref } from '@/lib/suggest/link';
import { articleUrl, averageOf, getThing, recordOf, wholeTourKey, type Average } from '@/lib/things';

type Props = { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: 'Ratings' };

const BAR: Record<Reaction, string> = { LIKED: 'bg-liked', FINE: 'bg-fine', DISLIKED: 'bg-disliked' };

/** One known thing: what it is, what everyone made of it, and what they said. */
export default async function ThingPage({ params, searchParams }: Props) {
  const key = decodeURIComponent((await params).key);
  const query = await searchParams;
  const profile = await requireProfile();
  const thing = await getThing(key, suggestionFromParams({ ...query, key }));
  if (!thing) notFound();

  const [following, near] = await Promise.all([followedBy(profile.id), peopleNear(profile)]);
  const who = query.who === 'following' || query.who === 'near' ? query.who : 'everyone';
  const among = who === 'following' ? following : who === 'near' ? (near ?? []) : undefined;
  const part = { OR: [{ catalogKey: key }, { catalogKey: { startsWith: `${key}:` } }] };

  const [everyone, followed, nearby, record, mine, posts] = await Promise.all([
    averageOf(key),
    averageOf(key, following),
    near && averageOf(key, near),
    recordOf(key),
    getDb().experience.findFirst({ where: { userId: profile.id, ...part }, orderBy: { createdAt: 'desc' }, select: { id: true, score: true } }),
    findPosts(profile.id, { ...part, ...(among && { userId: { in: among } }) }),
  ]);

  const reacted = REACTIONS.reduce((sum, reaction) => sum + record.reactions[reaction], 0);
  const matchups = record.won + record.lost;
  const tour = wholeTourKey(key);
  const source = articleUrl(key);
  const href = (next: string) => {
    const kept = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === 'string' && name !== 'who' ? [[name, value]] : [])));
    if (next !== 'everyone') kept.set('who', next);
    return `/thing/${encodeURIComponent(key)}${kept.size > 0 ? `?${kept}` : ''}`;
  };

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <div className="p-4">
        <div className="flex gap-4">
          <Picture category={thing.category} url={thing.imageUrl} size="h-36 w-28" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-mute">{CATEGORY_LABEL[thing.category]}</p>
            <h1 className="title mt-1 text-3xl">{thing.title}</h1>
            <p className="mt-1 text-sm">{thing.detail}</p>
            {thing.location && !thing.detail.includes(thing.location) && <p className="text-sm text-mute">{thing.location}</p>}
          </div>
        </div>

        <nav aria-label="Whose ratings" className="mt-4 grid grid-cols-3 gap-2">
          <Tile label="Everyone" average={everyone} href={href('everyone')} active={who === 'everyone'} empty="No ratings" />
          <Tile label="Following" average={followed} href={href('following')} active={who === 'following'} empty="None yet" />
          <Tile label="Near you" average={nearby} href={near ? href('near') : '/settings#city'} active={who === 'near'} empty={near ? 'None yet' : 'Set your city'} />
        </nav>

        {reacted > 0 && (
          <div className="mt-4">
            <div aria-hidden className="flex h-3 gap-0.5 overflow-hidden rounded-full">
              {REACTIONS.map((r) => record.reactions[r] > 0 && <span key={r} className={BAR[r]} style={{ flexGrow: record.reactions[r] }} />)}
            </div>
            <ul className="mt-1.5 flex flex-wrap justify-between gap-x-4 text-sm">
              {REACTIONS.map((r) => (
                <li key={r}>
                  <b className="tabular-nums">{record.reactions[r]}</b> {REACTION_LABEL[r].toLowerCase()}
                </li>
              ))}
            </ul>
            {matchups > 0 && (
              <p className="mt-1 text-sm text-mute">
                Picked over something else in {record.won} of {matchups} {matchups === 1 ? 'matchup' : 'matchups'}.
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          <Link href={logHref(thing)} className={`btn flex-1 ${mine ? 'btn-quiet' : 'btn-main'}`}>
            {mine ? 'Log it again' : 'Rate it'}
          </Link>
          {mine && (
            <Link href={`/experience/${mine.id}`} className="btn btn-main flex-1">
              {mine.score === null ? 'See yours' : `You gave it ${mine.score.toFixed(1)}`}
            </Link>
          )}
        </div>
        {tour && (
          <Link href={thingHref(tour)} className="mt-2 flex min-h-11 items-center font-bold underline underline-offset-4">
            All nights of this tour
          </Link>
        )}

        {thing.about && (
          <p className="mt-4 leading-snug">
            {thing.about}{' '}
            {source && (
              <a href={source} className="whitespace-nowrap text-mute underline underline-offset-2">
                From Wikipedia
              </a>
            )}
          </p>
        )}
      </div>

      <div className="border-t border-line">
        {posts.length === 0 ? (
          <p className="p-4 text-lg">
            {who === 'everyone' ? 'Nobody has rated this yet. Be the first.' : who === 'following' ? "Nobody you follow has rated this." : 'Nobody near you has rated this.'}
          </p>
        ) : (
          posts.map((post) => <Post key={post.id} post={post} />)
        )}
      </div>
    </div>
  );
}

function Tile({ label, average, href, active, empty }: { label: string; average: Average | null; href: string; active: boolean; empty: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] p-2 text-center text-sm ${active ? 'border-ink' : 'border-line'}`}
    >
      <span className="font-bold">{label}</span>
      {average ? (
        <>
          <Score value={average.score} size="large" />
          <span className="text-mute">{average.people === 1 ? '1 person' : `${average.people} people`}</span>
        </>
      ) : (
        <span className="text-mute">{empty}</span>
      )}
    </Link>
  );
}
