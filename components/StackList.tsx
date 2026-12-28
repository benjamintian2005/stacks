import Image from 'next/image';
import Link from 'next/link';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/categories';
import { formatDay } from '@/lib/dates';
import type { Slab } from '@/lib/stack';

/** One coloured slab per experience, touching like a real stack. The top three stand taller. */
export default function StackList({
  slabs,
  places,
  authors,
}: {
  slabs: Slab[];
  /** Rank by experience id. */
  places?: Map<string, number>;
  /** Username by experience id, for lists that mix people. */
  authors?: Map<string, string>;
}) {
  return (
    <ol className="space-y-0.5 overflow-hidden rounded-lg">
      {slabs.map((slab) => {
        const place = places?.get(slab.id);
        const size =
          place === 1 ? 'min-h-32 text-4xl' : place === 2 ? 'min-h-24 text-3xl' : place === 3 ? 'min-h-20 text-2xl' : 'min-h-16 text-xl';
        const photo = slab.photos[0];
        return (
          <li key={slab.id}>
            <Link
              href={`/experience/${slab.id}`}
              className={`flex items-stretch text-slab focus-visible:-outline-offset-4 focus-visible:outline-slab ${size} ${CATEGORY_COLOR[slab.category]}`}
            >
              {place !== undefined && (
                <span className="title flex w-14 shrink-0 items-center justify-center tabular-nums">
                  <span className="sr-only">Number </span>
                  {place}
                </span>
              )}
              <span className={`flex min-w-0 flex-1 flex-col justify-center gap-1 py-2.5 pr-3 ${place === undefined ? 'pl-4' : ''}`}>
                <span className="title">{slab.title}</span>
                <span className="text-sm font-medium leading-tight">
                  <span className="sr-only">{CATEGORY_LABEL[slab.category]}, </span>
                  {[authors?.has(slab.id) && `@${authors.get(slab.id)}`, formatDay(slab.experiencedAt), slab.location].filter(Boolean).join(', ')}
                </span>
              </span>
              {photo && (
                <span className="relative w-16 shrink-0">
                  <Image src={photo.url} alt="" fill sizes="64px" className="object-cover" />
                </span>
              )}
              {slab.rating !== null && (
                <span className="title flex w-14 shrink-0 items-center justify-center text-2xl tabular-nums">
                  {slab.rating}
                  <span className="sr-only"> out of 10</span>
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
