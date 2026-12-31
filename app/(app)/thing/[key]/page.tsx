import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Avatar from '@/components/Avatar';
import Picture from '@/components/Picture';
import Post from '@/components/Post';
import Score from '@/components/Score';
import WantButton from '@/components/WantButton';
import { requireProfile } from '@/lib/auth';
import { CATEGORY_LABEL } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { followedBy, peopleNear } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { REACTION_LABEL, REACTIONS, type Reaction } from '@/lib/ranking';
import { logHref, suggestionFromParams, thingHref, wholeTourKey } from '@/lib/suggest/link';
import { isActivity, nameOf, sentence } from '@/lib/suggest/verbs';
import { canStillDo, planName } from '@/lib/suggest/wish';
import { articleUrl, averageOf, getThing, placesOf, recordOf, type Average, type Thing } from '@/lib/things';
import { wantersOf, wantsAmong } from '@/lib/wants';

type Props = { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: 'Who did this' };

const BAR: Record<Reaction, string> = { LIKED: 'bg-liked', FINE: 'bg-fine', DISLIKED: 'bg-disliked' };

/** "12 people went skydiving", "3 people watched this" */
function headcount(thing: Thing, people: number): string {
  const verb = sentence({ verb: thing.verb, title: thing.title, catalogKey: thing.key, category: thing.category });
  return `${people === 1 ? '1 person' : `${people} people`} ${isActivity(thing.key) ? `${verb} ${thing.title}`.trim() : `${verb} this`}`;
}

/** One experience: who did it, what they made of it, and what they said. */
export default async function ThingPage({ params, searchParams }: Props) {
  const key = decodeURIComponent((await params).key);
  const query = await searchParams;
  const profile = await requireProfile();
  const thing = await getThing(key, suggestionFromParams({ ...query, key }));
  if (!thing) notFound();

  const [following, near] = await Promise.all([followedBy(profile.id), peopleNear(profile)]);
  const who = query.who === 'following' || query.who === 'near' ? query.who : 'everyone';
  const place = typeof query.place === 'string' ? query.place.slice(0, 100) : null;
  const among = who === 'following' ? following : who === 'near' ? (near ?? []) : undefined;
  const part = { OR: [{ catalogKey: key }, { catalogKey: { startsWith: `${key}:` } }] };

  const [everyone, followed, nearby, record, mine, posts, places, wanters, wants] = await Promise.all([
    averageOf(key),
    averageOf(key, following),
    near && averageOf(key, near),
    recordOf(key),
    getDb().experience.findFirst({ where: { userId: profile.id, ...part }, orderBy: { createdAt: 'desc' }, select: { id: true, score: true } }),
    findPosts(profile.id, {
      ...part,
      ...(among && { userId: { in: among } }),
      ...(place && { location: { startsWith: place, mode: 'insensitive' as const } }),
    }),
    isActivity(key) ? placesOf(key) : [],
    wantersOf(key, profile.id, following, among),
    wantsAmong(profile.id, [key]),
  ]);

  const reacted = REACTIONS.reduce((sum, reaction) => sum + record.reactions[reaction], 0);
  const matchups = record.won + record.lost;
  const tour = wholeTourKey(key);
  const source = articleUrl(key);
  const faces = posts.map((post) => post.user).filter((user, i, all) => all.findIndex((other) => other.id === user.id) === i).slice(0, 6);
  const href = (next: { who?: string; place?: string | null }) => {
    const kept = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === 'string' && name !== 'who' && name !== 'place' ? [[name, value]] : [])));
    const [whose, where] = [next.who ?? who, next.place === undefined ? place : next.place];
    if (whose !== 'everyone') kept.set('who', whose);
    if (where) kept.set('place', where);
    return `/thing/${encodeURIComponent(key)}${kept.size > 0 ? `?${kept}` : ''}`;
  };

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <div className="p-4">
        <div className="flex gap-4">
          <Picture category={thing.category} url={thing.imageUrl} size="h-32 w-24" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-mute">{CATEGORY_LABEL[thing.category]}</p>
            <h1 className="title mt-1 text-3xl">{nameOf(key, thing.title)}</h1>
            {!isActivity(key) && <p className="mt-1 text-sm">{thing.detail}</p>}
            {thing.location && !thing.detail.includes(thing.location) && <p className="text-sm text-mute">{thing.location}</p>}
          </div>
        </div>

        <p className="title mt-5 text-2xl">{everyone ? headcount(thing, everyone.people) : 'Nobody here has done this yet'}</p>
        <Faces people={faces} />

        <nav aria-label="Whose posts" className="mt-4 grid grid-cols-3 gap-2">
          <Tile label="Everyone" group={everyone} href={href({ who: 'everyone' })} active={who === 'everyone'} />
          <Tile label="Following" group={followed} href={href({ who: 'following' })} active={who === 'following'} />
          <Tile label="Near you" group={nearby} href={near ? href({ who: 'near' }) : '/settings#city'} active={who === 'near'} empty={near ? undefined : 'Set your city'} />
        </nav>

        <div className="mt-4 grid auto-cols-fr grid-flow-col gap-2">
          <Link href={logHref(thing)} className={`btn px-2 text-center ${mine ? 'btn-quiet' : 'btn-main'}`}>
            {mine ? 'I did it again' : everyone ? 'I did this too' : 'I did this'}
          </Link>
          {mine && (
            <Link href={`/experience/${mine.id}`} className="btn btn-main px-2 text-center">
              {mine.score === null ? 'See yours' : `You gave it ${mine.score.toFixed(1)}`}
            </Link>
          )}
          {!mine && canStillDo(key) && (
            <div>
              <WantButton initial={wants.get(key) === true} name={planName(key, thing.title)} thing={{ ...thing, location: null, detail: thing.detail.slice(0, 300) }} />
            </div>
          )}
        </div>
        {tour && (
          <Link href={thingHref(tour)} className="mt-2 flex min-h-11 items-center font-bold underline underline-offset-4">
            All nights of this tour
          </Link>
        )}

        {reacted > 0 && (
          <div className="mt-5">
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

        {wanters.count > 0 && (
          <div className="mt-5">
            <p className="font-bold">{wanters.count === 1 ? '1 person wants to do this' : `${wanters.count} people want to do this`}</p>
            <Faces people={wanters.people} />
          </div>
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

      {(places.length > 1 || place) && (
        <nav aria-label="Where" className="flex gap-1 overflow-x-auto px-4 pb-2 text-sm">
          {[{ place: null, people: 0 }, ...places].map((option) => {
            const active = (option.place ?? '').toLowerCase() === (place ?? '').toLowerCase();
            return (
              <Link
                key={option.place ?? 'all'}
                href={href({ place: option.place })}
                aria-current={active ? 'true' : undefined}
                className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 font-semibold ${active ? 'bg-ink text-ground' : 'text-mute'}`}
              >
                {option.place === null ? 'Anywhere' : `${option.place} (${option.people})`}
              </Link>
            );
          })}
        </nav>
      )}

      <div className="border-t border-line">
        {posts.length === 0 ? (
          <p className="p-4 text-lg">
            {who === 'following' ? 'Nobody you follow has done this.' : who === 'near' ? 'Nobody near you has done this.' : place ? `Nobody did this in ${place} yet.` : 'Go first. The next person who does it will find you here.'}
          </p>
        ) : (
          posts.map((post) => <Post key={post.id} post={post} followFor={profile.id} />)
        )}
      </div>
    </div>
  );
}

type Person = { id: string; username: string; displayName: string | null; avatarUrl: string | null };

function Faces({ people }: { people: Person[] }) {
  if (people.length === 0) return null;
  return (
    <div className="mt-2 flex -space-x-2">
      {people.map((person) => (
        <Link key={person.id} href={`/u/${person.username}`} aria-label={person.displayName || person.username} className="rounded-full border-2 border-ground">
          <Avatar person={person} />
        </Link>
      ))}
    </div>
  );
}

function Tile({ label, group, href, active, empty = 'Nobody yet' }: { label: string; group: Average | null; href: string; active: boolean; empty?: string }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`flex min-h-24 flex-col items-center justify-center gap-1 rounded-lg border-[1.5px] p-2 text-center text-sm ${active ? 'border-ink' : 'border-line'}`}
    >
      <span className="font-bold">{label}</span>
      {group ? (
        <>
          <span className="title text-2xl">{group.people === 1 ? '1 person' : `${group.people} people`}</span>
          {group.score !== null && <Score value={group.score} size="inline" />}
        </>
      ) : (
        <span className="text-mute">{empty}</span>
      )}
    </Link>
  );
}
