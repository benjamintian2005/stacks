import { redirect } from 'next/navigation';
import { requireUserId, getCurrentProfile } from '@/lib/auth';
import WelcomeForm from '@/components/WelcomeForm';

export default async function WelcomePage() {
  await requireUserId();
  const profile = await getCurrentProfile();
  if (profile) {
    redirect('/');
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4">
      <div className="w-full max-w-md">
        <h1 className="title mb-2 text-4xl">Choose a username</h1>
        <p className="mb-6 text-mute">
          This is how other people on Stacks will find and mention you.
        </p>
        <WelcomeForm />
      </div>
    </div>
  );
}
