import Link from 'next/link';
import LikeButton from '@/components/LikeButton';
import StackList from '@/components/StackList';
import type { Slab } from '@/lib/stack';

type FeedItem = Slab & {
  user: { username: string };
  _count: { likes: number };
  likes: { userId: string }[];
};

export default function ExperienceCard({ experience }: { experience: FeedItem }) {
  return (
    <article>
      <div className="flex items-center justify-between">
        <Link href={`/u/${experience.user.username}`} className="flex min-h-11 items-center font-bold">
          @{experience.user.username}
        </Link>
        <LikeButton
          experienceId={experience.id}
          initialCount={experience._count.likes}
          initialLiked={experience.likes.length > 0}
        />
      </div>
      <StackList slabs={[experience]} />
    </article>
  );
}
