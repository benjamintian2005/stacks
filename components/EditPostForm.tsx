'use client';

import { useState } from 'react';
import Link from 'next/link';
import MentionField from '@/components/MentionField';
import { editExperience } from '@/lib/actions/experiences';

export default function EditPostForm({ experienceId, initial }: { experienceId: string; initial: { description: string; location: string; experiencedAt: string } }) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const set = (change: Partial<typeof initial>) => setValues((before) => ({ ...before, ...change }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    // On success the server sends us back to the post and there is no result.
    const result = await editExperience(experienceId, values).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    if (!result) return;
    setError(result.error);
    setIsSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label htmlFor="description" className="mb-1 block font-bold">
          What you say about it
        </label>
        <MentionField id="description" rows={5} maxLength={5000} value={values.description} onChange={(description) => set({ description })} className="text-lg" />
      </div>
      <div>
        <label htmlFor="location" className="mb-1 block font-bold">
          Where <span className="font-normal text-mute">(optional)</span>
        </label>
        <input id="location" value={values.location} maxLength={200} onChange={(e) => set({ location: e.target.value })} className="field" />
      </div>
      <div>
        <label htmlFor="experiencedAt" className="mb-1 block font-bold">
          When
        </label>
        <input id="experiencedAt" type="date" required value={values.experiencedAt} onChange={(e) => set({ experiencedAt: e.target.value })} className="field appearance-none" />
      </div>
      {error && (
        <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Link href={`/experience/${experienceId}`} className="btn btn-quiet flex-1">
          Cancel
        </Link>
        <button type="submit" disabled={isSaving} className="btn btn-main flex-1">
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
