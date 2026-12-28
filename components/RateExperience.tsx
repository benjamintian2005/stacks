'use client';

import { useState, useTransition } from 'react';
import RatingPicker from '@/components/RatingPicker';
import { rateExperience } from '@/lib/actions/experiences';

/** Rate or re-rate something already logged. Picking a number goes straight on to its matchups. */
export default function RateExperience({ experienceId, rating }: { experienceId: string; rating: number | null }) {
  const [value, setValue] = useState(rating);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const picker = (
    <RatingPicker
      value={value}
      disabled={isPending}
      onChange={(n) => {
        setValue(n);
        startTransition(async () => {
          const result = await rateExperience(experienceId, n);
          if (result?.error) setError(result.error);
        });
      }}
    />
  );

  return (
    <div className="mt-6">
      {rating === null ? (
        picker
      ) : (
        <details>
          <summary className="flex min-h-12 items-center font-bold underline underline-offset-4">Change the rating</summary>
          <div className="mt-2">{picker}</div>
        </details>
      )}
      {error && (
        <p role="alert" className="mt-2 font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
