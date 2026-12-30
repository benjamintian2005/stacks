'use client';

import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import PhotoButton from '@/components/PhotoButton';
import { createProfile } from '@/lib/actions/profile';
import { uploadPicture } from '@/lib/picture';

const ACCOUNT = 'account';

/** Who you are, once. `accountPicture` is the photo you signed in with, which you can keep, change or leave out. */
export default function WelcomeForm({ accountPicture, folder }: { accountPicture: string | null; folder: string }) {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [picture, setPicture] = useState<{ value: string; shown: string } | null>(accountPicture ? { value: ACCOUNT, shown: accountPicture } : null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const shown = picture?.shown;
    return () => {
      if (shown?.startsWith('blob:')) URL.revokeObjectURL(shown);
    };
  }, [picture]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);
    // On success the server sends us home and there is no result.
    const result = await createProfile({ username, displayName, picture: picture?.value ?? null }).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    if (!result) return;
    setError(result.error ?? null);
    setIsSaving(false);
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="title flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full bg-line text-5xl uppercase">
          {picture ? (
            // Already the right size, and possibly still only on this device.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={picture.shown} alt="Your photo" className="h-full w-full object-cover" />
          ) : (
            <span aria-hidden>{(displayName || username)[0] ?? '?'}</span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-x-4">
          <PhotoButton
            aspect={1}
            round
            width={640}
            onPicture={async (blob) => setPicture({ value: await uploadPicture(blob, `${folder}picture.jpg`), shown: URL.createObjectURL(blob) })}
          >
            <Camera className="h-4 w-4" aria-hidden />
            {picture ? 'Change photo' : 'Add photo'}
          </PhotoButton>
          {picture && (
            <button type="button" onClick={() => setPicture(null)} className="min-h-11 text-sm font-bold underline underline-offset-4">
              No photo
            </button>
          )}
        </div>
      </div>
      <div>
        <label htmlFor="username" className="mb-1 block font-bold">
          Username
        </label>
        <input
          id="username"
          required
          minLength={3}
          maxLength={20}
          pattern="[a-zA-Z0-9_]+"
          title="Letters, numbers and underscores"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="username-help"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          className="field"
        />
        <p id="username-help" className="mt-1 text-sm text-mute">
          Letters, numbers and underscores. You can&apos;t change it later.
        </p>
      </div>
      <div>
        <label htmlFor="displayName" className="mb-1 block font-bold">
          Name <span className="font-normal text-mute">(optional)</span>
        </label>
        <input id="displayName" maxLength={50} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="field" />
      </div>
      {error && (
        <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button type="submit" disabled={isSaving} className="btn btn-main w-full">
        {isSaving ? 'Saving…' : 'Continue'}
      </button>
    </form>
  );
}
