import Line from '@/components/Line';
import type { Entry } from '@/lib/stack';
import { nameOf } from '@/lib/suggest/verbs';

/** Someone's ranking: number, name, score. */
export default function EntryList({ entries, isNumbered = false }: { entries: Entry[]; isNumbered?: boolean }) {
  return (
    <ol>
      {entries.map((entry, i) => (
        <li key={entry.id}>
          <Line href={`/experience/${entry.id}`} number={isNumbered ? i + 1 : undefined} title={nameOf(entry.catalogKey, entry.title)} right={entry.score?.toFixed(1)} />
        </li>
      ))}
    </ol>
  );
}
