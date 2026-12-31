import type { ReactNode } from 'react';
import { requireProfile } from '@/lib/auth';
import NavBar from '@/components/NavBar';
import PushKeeper from '@/components/PushKeeper';
import { countNew } from '@/lib/notifications';
import { pushPublicKey } from '@/lib/push';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();
  const publicKey = pushPublicKey();

  return (
    <div className="flex min-h-dvh flex-col-reverse justify-end pt-[env(safe-area-inset-top)] sm:flex-col sm:justify-start">
      <NavBar username={profile.username} news={await countNew(profile.id)} />
      {publicKey && <PushKeeper publicKey={publicKey} user={profile.id} />}
      <main className="pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">{children}</main>
    </div>
  );
}
