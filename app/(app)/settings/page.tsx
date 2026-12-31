import type { Metadata } from 'next';
import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import ActionButton from '@/components/ActionButton';
import AreaPicker from '@/components/AreaPicker';
import PersonLine from '@/components/PersonLine';
import ProfilePictures from '@/components/ProfilePictures';
import PushSwitch from '@/components/PushSwitch';
import SettingsForm from '@/components/SettingsForm';
import { unblockPerson } from '@/lib/actions/safety';
import { requireProfile } from '@/lib/auth';
import { isLocalMode } from '@/lib/local-mode';
import { pushPublicKey } from '@/lib/push';
import { blockedBy, countCases } from '@/lib/safety';
import { ownFolder } from '@/lib/uploads';
import { websiteLabel } from '@/lib/website';

export const metadata: Metadata = { title: 'Edit profile' };

export default async function SettingsPage() {
  const profile = await requireProfile();
  const publicKey = pushPublicKey();
  const [blocked, cases] = await Promise.all([blockedBy(profile.id), profile.isModerator ? countCases() : 0]);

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
      {publicKey && (
        <section id="notifications" className="mt-8 border-t border-line pt-6">
          <h2 className="mb-1 font-bold">Notifications</h2>
          <PushSwitch publicKey={publicKey} user={profile.id} />
        </section>
      )}
      <section id="city" className="mt-8 border-t border-line pt-6">
        <AreaPicker current={profile.areaName} />
      </section>
      {blocked.length > 0 && (
        <section className="mt-8 border-t border-line pt-6">
          <h2 className="font-bold">People you blocked</h2>
          <ul>
            {blocked.map((person) => (
              <PersonLine key={person.id} person={person}>
                <ActionButton action={unblockPerson.bind(null, person.id)}>
                  Unblock<span className="sr-only"> @{person.username}</span>
                </ActionButton>
              </PersonLine>
            ))}
          </ul>
        </section>
      )}
      {profile.isModerator && (
        <section className="mt-8 border-t border-line pt-6">
          <h2 className="font-bold">Reports</h2>
          <p className="text-mute">You look at what people report here.</p>
          <Link href="/reports" className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            {cases === 0 ? 'Nothing waiting' : cases === 1 ? '1 to look at' : `${cases} to look at`}
          </Link>
        </section>
      )}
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
