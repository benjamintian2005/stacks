'use client';

import { useState, useTransition } from 'react';
import { followUser, unfollowUser } from '@/lib/actions/follow';

export default function FollowButton({
  targetUserId,
  initialIsFollowing,
}: {
  targetUserId: string;
  initialIsFollowing: boolean;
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
      className={`btn shrink-0 ${isFollowingState ? 'btn-quiet' : 'btn-main'}`}
    >
      {isFollowingState ? 'Following' : 'Follow'}
    </button>
  );
}
