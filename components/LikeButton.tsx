'use client';

import { useState, useTransition } from 'react';
import { Heart } from 'lucide-react';
import { toggleLike } from '@/lib/actions/likes';

export default function LikeButton({
  experienceId,
  initialCount,
  initialLiked,
}: {
  experienceId: string;
  initialCount: number;
  initialLiked: boolean;
}) {
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(initialLiked);
  const [isPending, startTransition] = useTransition();

  const toggle = () => {
    setLiked(!liked);
    setCount((c) => (liked ? c - 1 : c + 1));
    startTransition(async () => {
      await toggleLike(experienceId);
    });
  };

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={toggle}
      aria-pressed={liked}
      aria-label={`Like, ${count} so far`}
      className={`flex min-h-11 min-w-11 items-center gap-1.5 px-2.5 font-semibold ${liked ? 'text-rose-600 dark:text-rose-400' : ''}`}
    >
      <Heart className="h-5 w-5" fill={liked ? 'currentColor' : 'none'} aria-hidden />
      {count > 0 && count}
    </button>
  );
}
