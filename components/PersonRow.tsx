import Link from 'next/link';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import type { Person } from '@/lib/people';

/** One person in a list. `me` is whoever is looking: you can't follow yourself. */
export default function PersonRow({ person, me }: { person: Person; me: string }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2">
      <Link href={`/u/${person.username}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
        <Avatar person={person} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-extrabold">{person.displayName || person.username}</span>
          <span className="truncate text-sm text-mute">{`@${person.username} · ${person.followsYou ? 'follows you' : `${person.logged} stacked`}`}</span>
          {person.bio && <span className="truncate text-sm">{person.bio}</span>}
        </span>
      </Link>
      {person.id !== me && <FollowButton targetUserId={person.id} isFollowing={person.isFollowed} followsYou={person.followsYou} small />}
    </li>
  );
}
