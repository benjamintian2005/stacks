'use client';

import { useOptimistic, useTransition } from 'react';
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
    <button type="button" disabled={isPending} onClick={toggle} aria-pressed={shown.liked} aria-label={`Like, ${shown.count} so far`} className={`link disabled:text-ink ${shown.liked ? 'font-bold' : ''}`}>
      {shown.liked ? 'Liked' : 'Like'}
      {shown.count > 0 && ` (${shown.count})`}
    </button>
  );
}
