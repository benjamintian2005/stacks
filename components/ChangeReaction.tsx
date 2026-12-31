'use client';

import { useState, useTransition } from 'react';
import ReactionPicker from '@/components/ReactionPicker';
import { reactToExperience } from '@/lib/actions/experiences';
import type { Reaction } from '@/lib/ranking';

/** Rank something again, or for the first time. Picking an answer goes straight on to its matchups. */
export default function ChangeReaction({ experienceId, reaction }: { experienceId: string; reaction: Reaction | null }) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const picker = (
    <ReactionPicker
      disabled={isPending}
      onPick={(next) => {
        setError(null);
        startTransition(async () => {
          const result = await reactToExperience(experienceId, next).catch(() => ({ error: "That didn't save. Try again." }));
          if (result?.error) setError(result.error);
        });
      }}
    />
  );

  return (
    <div className="mt-4">
      {reaction === null ? (
        picker
      ) : (
        <details>
          <summary className="link">Rank it again</summary>
          <div className="mb-2 mt-1">{picker}</div>
        </details>
      )}
      {error && (
        <p role="alert" className="mt-2 text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
