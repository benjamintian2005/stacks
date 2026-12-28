import type { Metadata } from 'next';
import Link from 'next/link';
import FollowButton from '@/components/FollowButton';
import LogSuggestions from '@/components/LogSuggestions';
import SearchBox from '@/components/SearchBox';
import StackList from '@/components/StackList';
import { requireUserId } from '@/lib/auth';
import { searchOthers, searchOwn, searchPeople } from '@/lib/search';

export const metadata: Metadata = { title: 'Search' };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const userId = await requireUserId();
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q.trim().slice(0, 120) : '';

  const [people, own, others] = await Promise.all([
    searchPeople(userId, query),
    query ? searchOwn(userId, query) : null,
    query ? searchOthers(userId, query) : null,
  ]);

  return (
    <div className="page">
      <h1 className="sr-only">Search</h1>
      <SearchBox initial={query} />

      {people.length > 0 && (
        <section className="mt-6">
          <h2 className="title mb-1 text-2xl">{query ? 'People' : 'New on Stacks'}</h2>
          <ul>
            {people.map((person) => (
              <li key={person.id} className="flex items-center justify-between gap-3 border-b border-line py-2">
                <Link href={`/u/${person.username}`} className="flex min-h-12 min-w-0 flex-1 flex-col justify-center">
                  <span className="truncate font-bold">{person.displayName || person.username}</span>
                  <span className="truncate text-sm text-mute">
                    @{person.username}, {person.logged} logged
                  </span>
                </Link>
                <FollowButton key={String(person.isFollowed)} targetUserId={person.id} initialIsFollowing={person.isFollowed} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {!query && people.length === 0 && (
        <p className="mt-6 text-lg">Search for a game, concert, movie or place to log it, or for something already in your stack. People show up here once they join.</p>
      )}

      {own && own.slabs.length > 0 && (
        <section className="mt-8">
          <h2 className="title mb-3 text-2xl">In your stack</h2>
          <StackList slabs={own.slabs} places={own.places} />
        </section>
      )}

      {others && others.slabs.length > 0 && (
        <section className="mt-8">
          <h2 className="title mb-3 text-2xl">Logged by others</h2>
          <StackList slabs={others.slabs} authors={others.authors} />
        </section>
      )}

      {query.length >= 3 && <LogSuggestions query={query} />}
    </div>
  );
}
