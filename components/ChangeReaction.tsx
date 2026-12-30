'use client';

import { useState, useTransition } from 'react';
import ReactionPicker from '@/components/ReactionPicker';
import { reactToExperience } from '@/lib/actions/experiences';
import type { Reaction } from '@/lib/ranking';

/** Rank something again, or for the first time. Picking a reaction goes straight on to its matchups. */
export default function ChangeReaction({ experienceId, reaction }: { experienceId: string; reaction: Reaction | null }) {
  const [value, setValue] = useState(reaction);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const picker = (
    <ReactionPicker
      // Left empty when ranking again, so that the same answer can be picked too.
      value={isPending ? value : reaction === null ? value : null}
      disabled={isPending}
      onChange={(next) => {
        setValue(next);
        startTransition(async () => {
          const result = await reactToExperience(experienceId, next);
          if (result?.error) setError(result.error);
        });
      }}
    />
  );

  return (
    <div>
      {reaction === null ? (
        picker
      ) : (
        <details>
          <summary className="flex min-h-12 items-center font-bold underline underline-offset-4">Rank it again</summary>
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
