'use client';

import Link from 'next/link';
import SearchMapButton from '@/components/SearchMapButton';
import { suggestionClass, suggestionId, SuggestionText } from '@/components/SuggestionList';
import { useSuggestions } from '@/components/useSuggestions';
import { logHref } from '@/lib/suggest/link';

/** Known things that match a search, one tap away from being logged. */
export default function LogSuggestions({ query }: { query: string }) {
  const { suggestions, status, searchMap } = useSuggestions(query);
  // Entries you already have are listed in their own section.
  const things = suggestions.filter((suggestion) => suggestion.source !== 'yours');

  return (
    <section className="mt-8">
      <h2 className="title mb-3 text-2xl">Log it</h2>
      <ul className="space-y-0.5 overflow-hidden rounded-lg">
        {things.map((suggestion) => (
          <li key={suggestionId(suggestion)}>
            <Link href={logHref(suggestion)} className={`${suggestionClass(suggestion)} focus-visible:-outline-offset-4 focus-visible:outline-slab`}>
              <SuggestionText suggestion={suggestion} />
            </Link>
          </li>
        ))}
      </ul>
      <p role="status" className="text-sm text-mute">
        {things.length === 0 && status === 'waiting' && 'Looking…'}
        {things.length === 0 && status === 'failed' && "Couldn't look that up right now."}
      </p>
      {(status === 'done' || status === 'failed') && <SearchMapButton key={query} onSearch={searchMap} />}
      <Link href={`/log?q=${encodeURIComponent(query)}`} className="flex min-h-12 items-center font-bold underline underline-offset-4">
        Log “{query}” in your own words
      </Link>
    </section>
  );
}
