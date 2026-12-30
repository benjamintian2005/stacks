'use client';

import { useOptimistic, useTransition } from 'react';
import { followUser, unfollowUser } from '@/lib/actions/follow';

export default function FollowButton({
  targetUserId,
  isFollowing,
  followsYou = false,
  small = false,
}: {
  targetUserId: string;
  isFollowing: boolean;
  followsYou?: boolean;
  small?: boolean;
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
      className={`btn shrink-0 disabled:opacity-100 ${shown ? 'btn-quiet' : 'btn-main'} ${small ? 'min-h-11 px-3 text-sm' : ''}`}
    >
      {shown ? 'Following' : followsYou ? 'Follow back' : 'Follow'}
    </button>
  );
}
