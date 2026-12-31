import { redirect } from 'next/navigation';
import { accountPicture, getCurrentProfile, requireUserId } from '@/lib/auth';
import { ownFolder } from '@/lib/uploads';
import WelcomeForm from '@/components/WelcomeForm';

export default async function WelcomePage() {
  const userId = await requireUserId();
  const profile = await getCurrentProfile();
  if (profile) {
    redirect('/');
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-6">
      <div className="w-full max-w-md">
        <h1 className="font-bold">Who are you?</h1>
        <p className="mb-6 text-mute">This is how other people on Stacks will find and mention you.</p>
        <WelcomeForm accountPicture={await accountPicture()} folder={ownFolder(userId)} />
      </div>
    </div>
  );
}
