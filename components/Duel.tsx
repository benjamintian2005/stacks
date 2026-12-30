'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { CATEGORY_COLOR, CATEGORY_LABEL, type Category } from '@/lib/categories';

export type Contender = { id: string; title: string; category: Category; detail: string; photoUrl: string | null };

/** Two slabs, tap the better one. Arrow keys work too. */
export default function Duel({ pair, onPick }: { pair: [Contender, Contender]; onPick: (winner: 0 | 1) => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') onPick(0);
      else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') onPick(1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onPick]);

  return (
    <div className="space-y-0.5 overflow-hidden rounded-lg">
      {pair.map((contender, i) => (
        <button
          // Keyed by place too, so a slab that stays on for the next round doesn't keep focus or press state.
          key={`${i}-${contender.id}`}
          type="button"
          onClick={() => onPick(i as 0 | 1)}
          className={`relative flex h-[27dvh] min-h-36 w-full flex-col justify-end overflow-hidden p-4 text-left text-slab focus-visible:-outline-offset-4 focus-visible:outline-slab active:brightness-90 ${CATEGORY_COLOR[contender.category]}`}
        >
          {contender.photoUrl && (
            <span className="absolute inset-y-0 right-0 w-1/3">
              <Image src={contender.photoUrl} alt="" fill sizes="220px" className="object-cover" unoptimized={contender.photoUrl.includes('wikimedia.org')} />
            </span>
          )}
          <span className="mb-auto text-sm font-bold">{CATEGORY_LABEL[contender.category]}</span>
          <span className={`title line-clamp-4 text-3xl ${contender.photoUrl ? 'pr-[36%]' : ''}`}>{contender.title}</span>
          <span className={`mt-1 text-sm font-medium ${contender.photoUrl ? 'pr-[36%]' : ''}`}>{contender.detail}</span>
        </button>
      ))}
    </div>
  );
}
