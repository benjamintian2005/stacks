'use client';

import { useOptimistic, useTransition } from 'react';
import { followUser, unfollowUser } from '@/lib/actions/follow';

export default function FollowButton({
  targetUserId,
  isFollowing,
  followsYou = false,
}: {
  targetUserId: string;
  isFollowing: boolean;
  followsYou?: boolean;
}) {
  // Changes at once. If saving fails it goes back by itself.
  const [shown, setShown] = useOptimistic(isFollowing);
  const [isPending, startTransition] = useTransition();

  const toggle = () =>
    startTransition(async () => {
      setShown(!shown);
      await (shown ? unfollowUser(targetUserId) : followUser(targetUserId)).catch(() => {});
    });

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={toggle}
      className={`link shrink-0 disabled:text-ink ${shown ? 'text-mute' : ''}`}
    >
      {shown ? 'Following' : followsYou ? 'Follow back' : 'Follow'}
    </button>
  );
}
