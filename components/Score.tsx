import type { Reaction } from '@/lib/ranking';

const COLOR: Record<Reaction, string> = { LIKED: 'bg-liked', FINE: 'bg-fine', DISLIKED: 'bg-disliked' };
/** An average has no reaction of its own, so it takes the colour of the range it falls in. */
const reactionOf = (score: number): Reaction => (score >= 6.65 ? 'LIKED' : score >= 3.35 ? 'FINE' : 'DISLIKED');

const SIZE = {
  /** Fits in a line of text. */
  inline: 'px-1.5 py-0.5 text-lg',
  row: 'min-w-11 px-1.5 py-1 text-xl',
  large: 'min-w-16 px-2 py-1.5 text-3xl',
};

/** A score out of 10, green, yellow or red. The number says it all; the colour only helps. */
export default function Score({ value, size = 'row' }: { value: number; size?: keyof typeof SIZE }) {
  return (
    <span className={`title inline-block rounded-md text-center tabular-nums text-slab ${COLOR[reactionOf(value)]} ${SIZE[size]}`}>
      {value.toFixed(1)}
      <span className="sr-only"> out of 10</span>
    </span>
  );
}
