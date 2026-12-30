import Link from 'next/link';
import Picture from '@/components/Picture';
import Score from '@/components/Score';
import { thingHref } from '@/lib/suggest/link';
import { nameOf } from '@/lib/suggest/verbs';
import type { Average, Thing } from '@/lib/things';

/** One known thing in search results, with what everyone made of it. */
export default function ThingRow({ thing, average }: { thing: Thing; average?: Average }) {
  return (
    <Link href={thingHref(thing.key)} className="flex min-h-18 items-center gap-3 border-b border-line py-2">
      <Picture category={thing.category} url={thing.imageUrl} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-extrabold leading-tight">{nameOf(thing.key, thing.title)}</span>
        <span className="line-clamp-2 text-sm leading-tight text-mute">{thing.detail}</span>
      </span>
      {!average && <span className="shrink-0 text-xs text-mute">Nobody yet</span>}
      {average && (
        <span className="flex shrink-0 flex-col items-center gap-0.5">
          {average.score !== null && <Score value={average.score} />}
          <span className="text-xs text-mute">{average.people === 1 ? '1 person' : `${average.people} people`}</span>
        </span>
      )}
    </Link>
  );
}
