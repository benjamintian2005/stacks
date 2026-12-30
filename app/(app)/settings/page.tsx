import type { Metadata } from 'next';
import { UserButton } from '@clerk/nextjs';
import AreaPicker from '@/components/AreaPicker';
import SettingsForm from '@/components/SettingsForm';
import { requireProfile } from '@/lib/auth';
import { isLocalMode } from '@/lib/local-mode';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const profile = await requireProfile();

  return (
    <div className="page">
      <div className="mb-6 flex items-start justify-between gap-3">
        <div>
          <h1 className="title text-4xl">Settings</h1>
          <p className="mt-1 text-mute">@{profile.username}</p>
        </div>
        {!isLocalMode && <UserButton />}
      </div>
      <SettingsForm initialDisplayName={profile.displayName ?? ''} initialBio={profile.bio ?? ''} />
      <section id="city" className="mt-8 border-t border-line pt-6">
        <AreaPicker current={profile.areaName} />
      </section>
    </div>
  );
}
