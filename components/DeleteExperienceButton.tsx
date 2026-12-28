'use client';

import { useTransition } from 'react';
import { deleteExperience } from '@/lib/actions/experiences';

export default function DeleteExperienceButton({ experienceId }: { experienceId: string }) {
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() => {
        if (!confirm('Delete this experience?')) return;
        startTransition(async () => {
          await deleteExperience(experienceId);
        });
      }}
      className="mt-8 min-h-12 font-bold text-red-700 underline underline-offset-4 disabled:opacity-50 dark:text-red-400"
    >
      Delete
    </button>
  );
}
