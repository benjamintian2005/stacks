import type { Metadata } from 'next';
import Link from 'next/link';
import ExperienceCard from '@/components/ExperienceCard';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { slabSelect } from '@/lib/stack';

export const metadata: Metadata = { title: 'Feed' };

export default async function FeedPage() {
  const userId = await requireUserId();

  const following = await getDb().follow.findMany({ where: { followerId: userId }, select: { followingId: true } });
  const experiences = await getDb().experience.findMany({
    where: { userId: { in: following.map((f) => f.followingId) } },
    select: {
      ...slabSelect,
      user: { select: { username: true } },
      likes: { where: { userId }, select: { userId: true } },
      _count: { select: { likes: true } },
    },
    orderBy: { experiencedAt: 'desc' },
    take: 50,
  });

  return (
    <div className="page">
      <h1 className="title mb-4 text-4xl">Feed</h1>
      {experiences.length === 0 && (
        <>
          <p className="text-lg">
            {following.length === 0 ? "You're not following anyone yet." : "The people you follow haven't logged anything yet."}
          </p>
          <Link href="/search" className="btn btn-main mt-6">
            Find people
          </Link>
        </>
      )}
      <div className="space-y-5">
        {experiences.map((experience) => (
          <ExperienceCard key={experience.id} experience={experience} />
        ))}
      </div>
    </div>
  );
}
