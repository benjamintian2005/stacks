'use client';

import { useEffect } from 'react';
import { Picture } from '@/components/Print';

export type Contender = { id: string; title: string; detail: string; /** Their own photo. */ photoUrl: string | null; /** Otherwise a picture of the thing. */ pictureUrl: string | null; date: Date };

/** Two photos, tap the better one. Arrow keys work too. */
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
    <div className="space-y-5">
      {pair.map(({ id, title, detail, photoUrl, pictureUrl, date }, i) => (
        <button
          // Keyed by place too, so one that stays on for the next round doesn't keep focus or press state.
          key={`${i}-${id}`}
          type="button"
          onClick={() => onPick(i as 0 | 1)}
          className="paper mx-auto block w-[min(18.25rem,34dvh)] min-w-48 p-2.5"
        >
          {photoUrl ? (
            <Picture url={photoUrl} alt="" date={date} shape="wide" />
          ) : pictureUrl ? (
            <Picture url={pictureUrl} alt="" />
          ) : (
            <span className="flex aspect-[4/3] items-center justify-center p-2.5 text-mute">{detail}</span>
          )}
          <span className="block px-1.5 pb-1 pt-2.5 text-left [overflow-wrap:anywhere]">{title}</span>
        </button>
      ))}
    </div>
  );
}
