import type { ReactNode } from 'react';
import { requireProfile } from '@/lib/auth';
import NavBar from '@/components/NavBar';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const profile = await requireProfile();

  return (
    <div className="flex min-h-dvh flex-col-reverse justify-end pt-[env(safe-area-inset-top)] sm:flex-col sm:justify-start">
      <NavBar username={profile.username} />
      <main className="pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">{children}</main>
    </div>
  );
}
