import type { Metadata } from 'next';
import Line from '@/components/Line';
import LogSuggestions from '@/components/LogSuggestions';
import PersonRow from '@/components/PersonRow';
import SearchBox from '@/components/SearchBox';
import { requireProfile } from '@/lib/auth';
import { popularThings, searchPeople } from '@/lib/search';
import { thingHref } from '@/lib/suggest/link';
import { nameOf } from '@/lib/suggest/verbs';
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
    <div className="page pt-3">
      <h1 className="sr-only">Search</h1>
      <SearchBox initial={query} />

      {things.length > 0 && (
        <section className="mt-6">
          <h2 className="font-bold">{query ? 'Things' : 'What people do most'}</h2>
          <ul>
            {things.map((thing) => {
              const people = scores.get(thing.key)?.people ?? 0;
              return (
                <li key={thing.key}>
                  <Line href={thingHref(thing.key)} title={nameOf(thing.key, thing.title)} detail={query ? thing.detail : undefined} right={people === 0 ? 'nobody yet' : people === 1 ? '1 person' : `${people} people`} />
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {people.length > 0 && (
        <section className="mt-6">
          <h2 className="font-bold">{query ? 'People' : 'New on Stacks'}</h2>
          <ul>
            {people.map((person) => (
              <PersonRow key={person.id} person={person} me={userId} />
            ))}
          </ul>
        </section>
      )}

      {!query && people.length === 0 && things.length === 0 && (
        <p className="mt-6">Search for anything you have done, from skydiving to an album, to see who else did it. People show up here once they join.</p>
      )}

      {query.length >= 3 && <LogSuggestions query={query} areaName={areaName} listed={things.map((thing) => thing.key)} />}
    </div>
  );
}
