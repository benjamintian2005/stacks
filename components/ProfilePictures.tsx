'use client';

import { useState } from 'react';
import Avatar from '@/components/Avatar';
import PhotoButton from '@/components/PhotoButton';
import { Picture } from '@/components/Print';
import { setPicture } from '@/lib/actions/profile';
import { uploadPicture } from '@/lib/picture';

type Which = 'avatarUrl' | 'bannerUrl';
type Person = { username: string; displayName: string | null; avatarUrl: string | null; bannerUrl: string | null };

/** A photo of you and the one on top of your pile, each saved as soon as you choose it. `folder` is where your uploads go. */
export default function ProfilePictures({ person, folder }: { person: Person; folder: string }) {
  const [error, setError] = useState<string | null>(null);

  const save = async (which: Which, url: string | null) => {
    setError(null);
    const result = await setPicture({ which, url }).catch(() => ({ error: "That didn't save. Check your connection and try again." }));
    if (result.error) throw new Error(result.error);
  };
  const replace = (which: Which, name: string) => async (picture: Blob) => save(which, await uploadPicture(picture, `${folder}${name}.jpg`));
  const remove = (which: Which) => save(which, null).catch((problem: Error) => setError(problem.message));

  return (
    <div>
      <div className="flex items-end gap-4">
        <Avatar person={person} size="h-24 w-24" />
        <div className="flex flex-wrap gap-x-5.5">
          <PhotoButton aspect={1} width={640} onPicture={replace('avatarUrl', 'picture')}>
            {person.avatarUrl ? 'Change photo' : 'Add a photo of you'}
          </PhotoButton>
          {person.avatarUrl && (
            <button type="button" onClick={() => void remove('avatarUrl')} className="link">
              Remove<span className="sr-only"> photo</span>
            </button>
          )}
        </div>
      </div>
      {person.bannerUrl && (
        <div className="paper mt-6 w-48 p-1.5">
          <Picture url={person.bannerUrl} alt="The photo on top of your pile" small />
        </div>
      )}
      <div className="flex flex-wrap gap-x-5.5">
        <PhotoButton aspect={4 / 3} width={1200} onPicture={replace('bannerUrl', 'cover')}>
          {person.bannerUrl ? 'Change the photo on top' : 'Choose the photo on top of your pile'}
        </PhotoButton>
        {person.bannerUrl && (
          <button type="button" onClick={() => void remove('bannerUrl')} className="link">
            Remove<span className="sr-only"> the photo on top</span>
          </button>
        )}
      </div>
      {!person.bannerUrl && <p className="text-mute">Until you do, it is your best one.</p>}
      {error && (
        <p role="alert" className="text-bad">
          {error}
        </p>
      )}
    </div>
  );
}
