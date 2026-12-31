'use client';

import Link from 'next/link';
import SearchMapButton from '@/components/SearchMapButton';
import { suggestionClass, suggestionId, SuggestionText } from '@/components/SuggestionList';
import { useSuggestions } from '@/components/useSuggestions';
import { logHref, thingHref } from '@/lib/suggest/link';

/** Known things that match a search but that nobody here has done yet, so they aren't in the list above. */
export default function LogSuggestions({ query, areaName, listed }: { query: string; areaName: string | null; /** Keys already on the page. */ listed: string[] }) {
  const { suggestions, status, searchMap } = useSuggestions(query, areaName);
  const things = suggestions.filter((suggestion) => suggestion.source !== 'yours' && suggestion.source !== 'others' && !listed.includes(suggestion.key ?? ''));

  return (
    <section className="mt-6">
      <h2 className="font-bold">Nobody here yet</h2>
      <ul>
        {things.map((suggestion) => (
          <li key={suggestionId(suggestion)}>
            <Link href={suggestion.key && !suggestion.vague ? thingHref(suggestion.key, suggestion) : logHref(suggestion)} className={suggestionClass}>
              <SuggestionText suggestion={suggestion} />
            </Link>
          </li>
        ))}
      </ul>
      <p role="status" className="text-mute">
        {things.length === 0 && status === 'waiting' && 'Looking…'}
        {things.length === 0 && status === 'failed' && "Couldn't look that up right now."}
      </p>
      {(status === 'done' || status === 'failed') && <SearchMapButton key={query} onSearch={searchMap} />}
      <Link href={`/log?q=${encodeURIComponent(query)}`} className="link [overflow-wrap:anywhere]">
        Stack “{query}”
      </Link>
    </section>
  );
}
