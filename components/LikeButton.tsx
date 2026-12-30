'use client';

import { useOptimistic, useTransition } from 'react';
import { Heart } from 'lucide-react';
import { setLike } from '@/lib/actions/likes';

export default function LikeButton({ experienceId, count, liked }: { experienceId: string; count: number; liked: boolean }) {
  // Changes at once. If saving fails it goes back by itself.
  const [shown, setShown] = useOptimistic({ count, liked });
  const [isPending, startTransition] = useTransition();

  const toggle = () =>
    startTransition(async () => {
      setShown({ liked: !shown.liked, count: shown.count + (shown.liked ? -1 : 1) });
      await setLike(experienceId, !shown.liked).catch(() => {});
    });

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={toggle}
      aria-pressed={shown.liked}
      aria-label={`Like, ${shown.count} so far`}
      className={`flex min-h-11 min-w-11 items-center gap-1.5 px-2.5 font-semibold ${shown.liked ? 'text-rose-600 dark:text-rose-400' : ''}`}
    >
      <Heart className="h-5 w-5" fill={shown.liked ? 'currentColor' : 'none'} aria-hidden />
      {shown.count > 0 && shown.count}
    </button>
  );
}
