'use client';

/** Ten big buttons: one tap, no slider to fight with. Arrow keys work because they are radio buttons. */
export default function RatingPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: number | null;
  onChange: (rating: number) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 font-bold">How good was it?</legend>
      <div className="grid grid-cols-5 gap-1.5">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <label
            key={n}
            className={`title relative flex h-14 items-center justify-center rounded-lg border-[1.5px] text-2xl tabular-nums has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink ${
              value === n ? 'border-ink bg-ink text-ground' : 'border-line'
            }`}
          >
            <input
              type="radio"
              name="rating"
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              aria-label={`${n} out of 10`}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {n}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
