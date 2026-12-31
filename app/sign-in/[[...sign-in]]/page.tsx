import { SignIn } from '@clerk/nextjs';
import PushKeeper from '@/components/PushKeeper';

export default function SignInPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4">
      <h1 className="title text-5xl">Stacks</h1>
      <SignIn />
      <PushKeeper />
    </div>
  );
}
