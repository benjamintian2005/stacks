import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import FollowButton from '@/components/FollowButton';
import StackList from '@/components/StackList';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { bestFirst, slabSelect } from '@/lib/stack';

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}

export default async function ProfilePage({ params }: Props) {
  const { username } = await params;
  const userId = await requireUserId();
  const profile = await getDb().profile.findUnique({ where: { username } });
  if (!profile) notFound();

  const isOwnProfile = profile.id === userId;
  const [following, experiences] = await Promise.all([
    isOwnProfile
      ? null
      : getDb().follow.findUnique({ where: { followerId_followingId: { followerId: userId, followingId: profile.id } } }),
    getDb().experience.findMany({ where: { userId: profile.id }, select: slabSelect, orderBy: bestFirst }),
  ]);
  const places = new Map(experiences.filter((slab) => slab.rankOrder !== null).map((slab, i) => [slab.id, i + 1]));

  return (
    <div className="page">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="title text-4xl">{profile.displayName || profile.username}</h1>
          <p className="mt-1 text-mute">@{profile.username}</p>
        </div>
        {isOwnProfile ? (
          <Link href="/settings" className="btn btn-quiet shrink-0">
            Settings
          </Link>
        ) : (
          <FollowButton targetUserId={profile.id} initialIsFollowing={!!following} />
        )}
      </div>
      {profile.bio && <p className="mt-4 text-lg">{profile.bio}</p>}

      <div className="mt-6">
        {experiences.length === 0 ? <p className="text-lg">Nothing logged yet.</p> : <StackList slabs={experiences} places={places} />}
      </div>
    </div>
  );
}
