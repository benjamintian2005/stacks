import type { ReactNode } from 'react';
import { requireProfile } from '@/lib/auth';
import Header from '@/components/Header';
import PushKeeper from '@/components/PushKeeper';
import { countNew } from '@/lib/notifications';
import { pushPublicKey } from '@/lib/push';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();
  const publicKey = pushPublicKey();

  return (
    <div className="mx-auto max-w-[28rem] pt-[env(safe-area-inset-top)]">
      <Header username={profile.username} news={await countNew(profile.id)} />
      {publicKey && <PushKeeper publicKey={publicKey} user={profile.id} />}
      <main>{children}</main>
    </div>
  );
}
