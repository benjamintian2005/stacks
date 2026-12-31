'use client';

import { useState } from 'react';
import MentionField from '@/components/MentionField';
import { updateProfile } from '@/lib/actions/profile';

const LONGEST_BIO = 300;

export default function SettingsForm({ initial }: { initial: { displayName: string; bio: string; website: string } }) {
  const [values, setValues] = useState(initial);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const set = (change: Partial<typeof initial>) => {
    setValues((before) => ({ ...before, ...change }));
    setMessage(null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    const result = await updateProfile(values).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    setMessage(result.error ? { error: true, text: result.error } : { error: false, text: 'Saved.' });
    setIsSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div>
        <label htmlFor="displayName" className="mb-1 block">
          Name
        </label>
        <input id="displayName" maxLength={50} autoComplete="name" value={values.displayName} onChange={(e) => set({ displayName: e.target.value })} className="field" />
      </div>
      <div>
        <div className="mb-1 flex items-baseline justify-between gap-3">
          <label htmlFor="bio" >
            Bio
          </label>
          <span className="tabular-nums text-mute">
            {values.bio.length}/{LONGEST_BIO}
          </span>
        </div>
        <MentionField id="bio" rows={4} maxLength={LONGEST_BIO} value={values.bio} onChange={(bio) => set({ bio })} />
      </div>
      <div>
        <label htmlFor="website" className="mb-1 block">
          Link <span className="text-mute">(optional)</span>
        </label>
        <input
          id="website"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoComplete="url"
          maxLength={200}
          placeholder="yoursite.com"
          value={values.website}
          onChange={(e) => set({ website: e.target.value })}
          className="field"
        />
      </div>
      {message && (
        <p role={message.error ? 'alert' : 'status'} className={message.error ? 'text-bad' : undefined}>
          {message.text}
        </p>
      )}
      <button type="submit" disabled={isSaving} className="btn w-full">
        {isSaving ? 'Saving…' : 'Save'}
      </button>
    </form>
  );
}
