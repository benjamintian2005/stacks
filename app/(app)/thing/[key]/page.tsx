import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import BottomBar from '@/components/BottomBar';
import { whatOf, whoseIs } from '@/components/Caption';
import { Picture } from '@/components/Print';
import WantButton from '@/components/WantButton';
import { requireProfile } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { followedBy, peopleNear } from '@/lib/people';
import { findPosts, type PostData } from '@/lib/posts';
import { logHref, suggestionFromParams, thingHref, wholeTourKey } from '@/lib/suggest/link';
import { didIt, isActivity, nameOf, sentence } from '@/lib/suggest/verbs';
import { canStillDo, planName } from '@/lib/suggest/wish';
import { articleUrl, averageOf, crowdOf, getThing, placesOf, type Thing } from '@/lib/things';
import { wantersOf, wantsAmong } from '@/lib/wants';

type Props = { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export const metadata: Metadata = { title: 'Who did this' };

/** "12 people went skydiving", "3 people hiked it" */
function headcount(thing: Thing, people: number, usual: string | null): string {
  const verb = sentence({ verb: isActivity(thing.key) ? thing.verb : usual, title: thing.title, catalogKey: thing.key, category: thing.category });
  return `${people === 1 ? '1 person' : `${people} people`} ${isActivity(thing.key) ? `${verb} ${thing.title}`.trim() : didIt(verb)}`;
}

/** One experience: everyone's photos of it, side by side. */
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

  const [everyone, followed, nearby, crowd, posts, places, wanters, wants] = await Promise.all([
    averageOf(key),
    averageOf(key, following),
    near && averageOf(key, near),
    crowdOf(key),
    findPosts(profile.id, {
      OR: [{ catalogKey: key }, { catalogKey: { startsWith: `${key}:` } }],
      ...(among && { userId: { in: among } }),
      ...(place && { location: { startsWith: place, mode: 'insensitive' as const } }),
    }),
    isActivity(key) ? placesOf(key) : [],
    wantersOf(key, profile.id, following, among),
    wantsAmong(profile.id, [key]),
  ]);

  const { liked } = crowd;
  const isDone = wants.get(key) === null;
  const tour = wholeTourKey(key);
  const source = articleUrl(key);
  const href = (next: { who?: string; place?: string | null }) => {
    const kept = new URLSearchParams(Object.entries(query).flatMap(([name, value]) => (typeof value === 'string' && name !== 'who' && name !== 'place' ? [[name, value]] : [])));
    const [whose, where] = [next.who ?? who, next.place === undefined ? place : next.place];
    if (whose !== 'everyone') kept.set('who', whose);
    if (where) kept.set('place', where);
    return `/thing/${encodeURIComponent(key)}${kept.size > 0 ? `?${kept}` : ''}`;
  };
  const isPlace = (other: string | null) => (other ?? '').toLowerCase() === (place ?? '').toLowerCase();
  const about = [!isActivity(key) && thing.detail, !thing.detail.includes(thing.location ?? '') && thing.location].filter(Boolean).join(', ');

  return (
    <div className="page">
      <h1 className="font-bold [overflow-wrap:anywhere]">{nameOf(key, thing.title)}</h1>
      <p>
        {everyone ? `${headcount(thing, everyone.people, crowd.verb)}.` : 'Nobody here has done this yet.'}
        {everyone && liked > 0 && ` ${liked === everyone.people ? (liked === 1 ? 'They liked it.' : `All ${liked} liked it.`) : `${liked} liked it.`}`}
      </p>
      {everyone && (
        <nav aria-label="Whose photos" className="flex flex-wrap gap-x-5.5">
          <Choice href={href({ who: 'everyone' })} isChosen={who === 'everyone'}>
            Everyone
          </Choice>
          <Choice href={href({ who: 'following' })} isChosen={who === 'following'}>
            Friends ({followed?.people ?? 0})
          </Choice>
          <Choice href={near ? href({ who: 'near' }) : '/settings#city'} isChosen={who === 'near'}>
            Near you{near && ` (${nearby?.people ?? 0})`}
          </Choice>
        </nav>
      )}
      {(places.length > 1 || place) && (
        <nav aria-label="Where" className="flex flex-wrap gap-x-5.5">
          <Choice href={href({ place: null })} isChosen={!place}>
            Anywhere
          </Choice>
          {places.map((option) => (
            <Choice key={option.place} href={href({ place: option.place })} isChosen={isPlace(option.place)}>
              {option.place} ({option.people})
            </Choice>
          ))}
        </nav>
      )}

      {posts.length > 0 ? (
        <ul className="mt-2 grid grid-cols-2 items-start gap-4.5">
          {posts.map((post) => (
            <SmallPost key={post.id} post={post} />
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-mute">
          {!everyone
            ? 'Go first. The next person who does it will find you here.'
            : who === 'following'
              ? 'Nobody you follow has done this.'
              : who === 'near'
                ? 'Nobody near you has done this.'
                : `Nobody did this in ${place} yet.`}
        </p>
      )}

      <div className="mt-8">
        {wanters.count > 0 && (
          <p>
            {wanters.count === 1 ? '1 person wants' : `${wanters.count} people want`} to do this:{' '}
            {wanters.people.map((person, i) => (
              <span key={person.id}>
                {i > 0 && ', '}
                <Link href={`/u/${person.username}`} className="underline underline-offset-3">
                  {person.displayName || person.username}
                </Link>
              </span>
            ))}
          </p>
        )}
        <div className="flex flex-wrap gap-x-5.5">
          {!isDone && canStillDo(key) && (
            <WantButton initial={wants.get(key) === true} name={planName(key, thing.title)} thing={{ ...thing, location: null, detail: thing.detail.slice(0, 300) }} />
          )}
          {tour && (
            <Link href={thingHref(tour)} className="link">
              All nights of this tour
            </Link>
          )}
        </div>
        {(about || thing.about || thing.imageUrl) && (
          <div className="mt-4 after:block after:clear-both">
            {thing.imageUrl && (
              <div className="paper float-left mb-2 mr-4 w-32 p-1.5">
                <Picture url={thing.imageUrl} alt={`Picture of ${nameOf(key, thing.title)}`} small />
              </div>
            )}
            {about && <p className="text-mute">{about}</p>}
            {thing.about && (
              <p>
                {thing.about}{' '}
                {source && (
                  <a href={source} className="whitespace-nowrap underline underline-offset-3">
                    From Wikipedia
                  </a>
                )}
              </p>
            )}
          </div>
        )}
      </div>
      <BottomBar href={logHref(thing)}>{isDone ? 'I did it again' : everyone ? 'I did this too' : 'I did this'}</BottomBar>
    </div>
  );
}

function Choice({ href, isChosen, children }: { href: string; isChosen: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} scroll={false} replace aria-current={isChosen ? 'true' : undefined} className="link aria-[current]:no-underline">
      {children}
    </Link>
  );
}

function SmallPost({ post }: { post: PostData }) {
  const [photo] = post.photos;
  return (
    <li>
      <Link href={`/experience/${post.id}`} className="paper block p-1.5">
        {photo ? (
          <Picture url={photo.url} alt={whatOf(post)} date={post.experiencedAt} small />
        ) : (
          <span className="block aspect-[4/3] overflow-hidden px-1 py-0.5">
            <span className="line-clamp-4 max-[22rem]:line-clamp-3 [overflow-wrap:anywhere]">{post.description || [formatDay(post.experiencedAt), post.location].filter(Boolean).join(', ')}</span>
          </span>
        )}
        <span className="flex justify-between gap-2 px-1 pb-0.5 pt-1.5">
          <span className="truncate">{whoseIs(post)}</span>
          {post.score !== null && (
            <span className="tabular-nums">
              {post.score.toFixed(1)}
              <span className="sr-only"> out of 10</span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
