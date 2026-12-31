import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignOutButton } from '@clerk/nextjs';
import { getCurrentProfile } from '@/lib/auth';
import { isLocalMode } from '@/lib/local-mode';

export const metadata: Metadata = { title: 'Suspended' };

export default async function SuspendedPage() {
  if (!(await getCurrentProfile())?.suspendedAt) redirect('/');

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-md">
        <h1 className="title mb-2 text-4xl">Your account is suspended</h1>
        <p className="mb-6 text-lg">People reported something you posted or did here. Nobody can see your profile or posts at the moment, and you can&apos;t use Stacks.</p>
        {!isLocalMode && (
          <SignOutButton>
            <button type="button" className="btn btn-quiet w-full">
              Sign out
            </button>
          </SignOutButton>
        )}
      </div>
    </main>
  );
}
