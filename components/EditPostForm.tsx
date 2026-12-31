'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import MentionField from '@/components/MentionField';
import { editExperience } from '@/lib/actions/experiences';

export default function EditPostForm({ experienceId, initial }: { experienceId: string; initial: { description: string; location: string; experiencedAt: string } }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const set = (change: Partial<typeof initial>) => setValues((before) => ({ ...before, ...change }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    const result = await editExperience(experienceId, values).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    // Back to the post, which shows the change already.
    if (!result) return router.back();
    setError(result.error);
    setIsSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label htmlFor="description" className="mb-1 block">
          What you say about it
        </label>
        <MentionField id="description" rows={5} maxLength={5000} value={values.description} onChange={(description) => set({ description })} />
      </div>
      <div>
        <label htmlFor="location" className="mb-1 block">
          Where <span className="text-mute">(optional)</span>
        </label>
        <input id="location" value={values.location} maxLength={200} onChange={(e) => set({ location: e.target.value })} className="field" />
      </div>
      <div>
        <label htmlFor="experiencedAt" className="mb-1 block">
          When
        </label>
        <input id="experiencedAt" type="date" required value={values.experiencedAt} onChange={(e) => set({ experiencedAt: e.target.value })} className="field appearance-none" />
      </div>
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" disabled={isSaving} className="btn flex-1">
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </form>
  );
}
