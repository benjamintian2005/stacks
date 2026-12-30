import type { Metadata } from 'next';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import LogSuggestions from '@/components/LogSuggestions';
import SearchBox from '@/components/SearchBox';
import ThingRow from '@/components/ThingRow';
import { requireProfile } from '@/lib/auth';
import { popularThings, searchPeople } from '@/lib/search';
import { averages, searchThings } from '@/lib/things';

export const metadata: Metadata = { title: 'Search' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { id: userId, areaName } = await requireProfile();
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q.trim().slice(0, 120) : '';

  const [people, things] = await Promise.all([
    searchPeople(userId, query),
    query ? searchThings(query).then((found) => found.map(({ thing }) => thing)) : popularThings(),
  ]);
  const scores = await averages(things.map((thing) => thing.key));

  return (
    <div className="page">
      <h1 className="sr-only">Search</h1>
      <SearchBox initial={query} />

      {things.length > 0 && (
        <section className="mt-6">
          <h2 className="title mb-1 text-2xl">{query ? 'People did this' : 'What people do most'}</h2>
          {things.map((thing) => (
            <ThingRow key={thing.key} thing={thing} average={scores.get(thing.key)} />
          ))}
        </section>
      )}

      {people.length > 0 && (
        <section className="mt-8">
          <h2 className="title mb-1 text-2xl">{query ? 'People' : 'New on Stacks'}</h2>
          <ul>
            {people.map((person) => (
              <li key={person.id} className="flex items-center gap-3 border-b border-line py-2">
                <Avatar person={person} />
                <Link href={`/u/${person.username}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center">
                  <span className="truncate font-extrabold">{person.displayName || person.username}</span>
                  <span className="truncate text-sm text-mute">
                    @{person.username} · {person.logged} logged
                  </span>
                </Link>
                <FollowButton key={String(person.isFollowed)} targetUserId={person.id} initialIsFollowing={person.isFollowed} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!query && people.length === 0 && things.length === 0 && (
        <p className="mt-6 text-lg">Search for anything you have done, from skydiving to an album, to see who else did it. People show up here once they join.</p>
      )}

      {query.length >= 3 && <LogSuggestions query={query} areaName={areaName} listed={things.map((thing) => thing.key)} />}
    </div>
  );
}
