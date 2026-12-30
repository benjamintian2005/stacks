import type { Metadata } from 'next';
import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import AreaPicker from '@/components/AreaPicker';
import ProfilePictures from '@/components/ProfilePictures';
import SettingsForm from '@/components/SettingsForm';
import { requireProfile } from '@/lib/auth';
import { isLocalMode } from '@/lib/local-mode';
import { ownFolder } from '@/lib/uploads';
import { websiteLabel } from '@/lib/website';

export const metadata: Metadata = { title: 'Edit profile' };

export default async function SettingsPage() {
  const profile = await requireProfile();

  return (
    <div className="page">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="title text-4xl">Edit profile</h1>
        <Link href={`/u/${profile.username}`} className="flex min-h-11 shrink-0 items-center font-bold underline underline-offset-4">
          See it
        </Link>
      </div>
      <ProfilePictures person={profile} folder={ownFolder(profile.id)} />
      <div className="mt-6">
        <SettingsForm initial={{ displayName: profile.displayName ?? '', bio: profile.bio ?? '', website: profile.website ? websiteLabel(profile.website) : '' }} />
      </div>
      <section id="city" className="mt-8 border-t border-line pt-6">
        <AreaPicker current={profile.areaName} />
      </section>
      {!isLocalMode && (
        <section className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-6">
          <div>
            <h2 className="font-bold">Account</h2>
            <p className="text-mute">Signing in and out, for @{profile.username}</p>
          </div>
          <UserButton />
        </section>
      )}
    </div>
  );
}
