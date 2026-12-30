'use client';

import { Frown, Meh, Smile } from 'lucide-react';
import { REACTION_LABEL, REACTIONS, type Reaction } from '@/lib/ranking';

const LOOK = {
  LIKED: { icon: Smile, color: 'bg-liked' },
  FINE: { icon: Meh, color: 'bg-fine' },
  DISLIKED: { icon: Frown, color: 'bg-disliked' },
};

/** Three big buttons instead of a number. Arrow keys work because they are radio buttons. */
export default function ReactionPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: Reaction | null;
  onChange: (reaction: Reaction) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 font-bold">Did you like it?</legend>
      <div className="grid grid-cols-3 gap-2">
        {REACTIONS.map((reaction) => {
          const { icon: Icon, color } = LOOK[reaction];
          const chosen = value === reaction;
          return (
            <label
              key={reaction}
              className={`relative flex min-h-24 flex-col items-center justify-center gap-1.5 rounded-lg border-[1.5px] px-1 text-center text-sm font-bold leading-tight has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${
                chosen ? `border-transparent text-slab ${color}` : 'border-line'
              }`}
            >
              <input
                type="radio"
                name="reaction"
                value={reaction}
                checked={chosen}
                onChange={() => onChange(reaction)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <span aria-hidden className={`rounded-full text-slab ${color}`}>
                <Icon className="h-9 w-9" strokeWidth={1.75} />
              </span>
              {REACTION_LABEL[reaction]}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
