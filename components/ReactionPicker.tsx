import { REACTIONS, type Reaction } from '@/lib/ranking';

const ANSWER: Record<Reaction, string> = { LIKED: 'Yes', FINE: 'It was fine', DISLIKED: 'No' };

/** The only rating there is. Tapping an answer goes straight on. */
export default function ReactionPicker({ onPick, disabled = false }: { onPick: (reaction: Reaction) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-3">Did you like it?</legend>
      <div className="grid grid-cols-3 gap-2.5">
        {REACTIONS.map((reaction) => (
          <button key={reaction} type="button" onClick={() => onPick(reaction)} className="btn min-h-14 px-1">
            {ANSWER[reaction]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
