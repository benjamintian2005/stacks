'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Camera } from 'lucide-react';
import Avatar, { personColor } from '@/components/Avatar';
import PhotoButton from '@/components/PhotoButton';
import { setPicture } from '@/lib/actions/profile';
import { uploadPicture } from '@/lib/picture';

type Which = 'avatarUrl' | 'bannerUrl';
type Person = { username: string; displayName: string | null; avatarUrl: string | null; bannerUrl: string | null };

/** Your cover and picture, each saved as soon as you choose it. `folder` is where your uploads go. */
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
      <div className={`relative aspect-[3/1] overflow-hidden rounded-xl ${personColor(person.username, 3)}`}>
        {person.bannerUrl && <Image src={person.bannerUrl} alt="Your cover" fill sizes="(min-width: 640px) 608px, 100vw" className="object-cover" />}
      </div>
      <div className="flex items-start gap-3 px-3">
        <span className="-mt-10 shrink-0 rounded-full border-4 border-ground">
          <Avatar person={person} size="h-24 w-24 text-5xl" />
        </span>
        <div className="flex flex-1 flex-wrap items-center gap-2 pt-3">
          <PhotoButton aspect={1} round width={640} onPicture={replace('avatarUrl', 'picture')}>
            <Camera className="h-4 w-4" aria-hidden />
            {person.avatarUrl ? 'Change photo' : 'Add photo'}
          </PhotoButton>
          <PhotoButton aspect={3} width={1500} onPicture={replace('bannerUrl', 'cover')}>
            <Camera className="h-4 w-4" aria-hidden />
            {person.bannerUrl ? 'Change cover' : 'Add cover'}
          </PhotoButton>
        </div>
      </div>
      {(person.avatarUrl || person.bannerUrl) && (
        <div className="flex flex-wrap gap-x-5 px-3 text-sm">
          {person.avatarUrl && (
            <button type="button" onClick={() => void remove('avatarUrl')} className="min-h-11 font-bold underline underline-offset-4">
              Remove photo
            </button>
          )}
          {person.bannerUrl && (
            <button type="button" onClick={() => void remove('bannerUrl')} className="min-h-11 font-bold underline underline-offset-4">
              Remove cover
            </button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="font-semibold text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
