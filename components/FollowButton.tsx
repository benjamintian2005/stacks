'use client';

import { useState, useTransition } from 'react';
import { followUser, unfollowUser } from '@/lib/actions/follow';

export default function FollowButton({
  targetUserId,
  initialIsFollowing,
  small = false,
}: {
  targetUserId: string;
  initialIsFollowing: boolean;
  small?: boolean;
}) {
  const [isFollowingState, setIsFollowing] = useState(initialIsFollowing);
  const [isPending, startTransition] = useTransition();

  const toggle = () => {
    startTransition(async () => {
      if (isFollowingState) {
        await unfollowUser(targetUserId);
        setIsFollowing(false);
      } else {
        await followUser(targetUserId);
        setIsFollowing(true);
      }
    });
  };

  return (
    <button
      type="button"
      disabled={isPending}
      onClick={toggle}
      className={`btn shrink-0 ${isFollowingState || small ? 'btn-quiet' : 'btn-main'} ${small ? 'min-h-11 px-3 text-sm text-ink' : ''}`}
    >
      {isFollowingState ? 'Following' : 'Follow'}
    </button>
  );
}
