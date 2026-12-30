import Link from 'next/link';
import Picture from '@/components/Picture';
import Score from '@/components/Score';
import { formatDay } from '@/lib/dates';
import type { Entry } from '@/lib/stack';
import { nameOf } from '@/lib/suggest/verbs';

/** Someone's ranking: place, picture, name, score. */
export default function EntryList({ entries, places, pictures }: { entries: Entry[]; /** Rank by experience id. */ places?: Map<string, number>; pictures: Map<string, string> }) {
  return (
    <ol>
      {entries.map((entry) => {
        const place = places?.get(entry.id);
        return (
          <li key={entry.id} className="border-b border-line">
            <Link href={`/experience/${entry.id}`} className="flex min-h-18 items-center gap-3 py-2">
              {place !== undefined && (
                <span className={`title w-8 shrink-0 text-center tabular-nums ${place <= 3 ? 'text-3xl' : 'text-xl text-mute'}`}>
                  <span className="sr-only">Number </span>
                  {place}
                </span>
              )}
              <Picture category={entry.category} url={entry.photos[0]?.url ?? pictures.get(entry.catalogKey ?? '') ?? null} />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="font-extrabold leading-tight [overflow-wrap:anywhere]">{nameOf(entry.catalogKey, entry.title)}</span>
                <span className="text-sm leading-tight text-mute">{[formatDay(entry.experiencedAt), entry.location].filter(Boolean).join(' · ')}</span>
              </span>
              {entry.score !== null && <Score value={entry.score} />}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
