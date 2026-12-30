import Link from 'next/link';
import AreaPicker from '@/components/AreaPicker';
import Avatar from '@/components/Avatar';
import Post from '@/components/Post';
import Tabs from '@/components/Tabs';
import { requireProfile } from '@/lib/auth';
import { followedBy, livesNear } from '@/lib/people';
import { findPosts } from '@/lib/posts';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const profile = await requireProfile();
  const { tab } = await searchParams;
  const following = await followedBy(profile.id);
  // With nobody to follow yet, your own posts alone would make a sad first screen.
  const shown = tab === 'everyone' || tab === 'near' || tab === 'following' ? tab : following.length > 0 ? 'following' : 'everyone';

  // Strangers only see things with a known identity here. What people put in their own words ("Dan's
  // birthday") stays with the people who follow them, and on their profile.
  const known = { catalogKey: { not: null } };
  const near = livesNear(profile);
  const posts =
    shown === 'following'
      ? await findPosts(profile.id, { userId: { in: [...following, profile.id] } })
      : shown === 'near'
        ? near && (await findPosts(profile.id, { user: near, ...known }))
        : await findPosts(profile.id, { OR: [known, { userId: { in: [...following, profile.id] } }] });

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <h1 className="sr-only">Home</h1>
      <Tabs
        label="Whose posts"
        tabs={[
          { href: '/?tab=following', label: 'Following', active: shown === 'following' },
          { href: '/?tab=near', label: 'Near you', active: shown === 'near' },
          { href: '/?tab=everyone', label: 'Everyone', active: shown === 'everyone' },
        ]}
      />
      <Link href="/log" className="flex min-h-18 items-center gap-3 border-b border-line px-4 py-3">
        <Avatar person={profile} />
        <span className="flex-1 text-xl text-mute">What did you do?</span>
        <span className="btn btn-main min-h-11">Log it</span>
      </Link>

      {posts === null ? (
        <div className="p-4">
          <AreaPicker current={null} />
        </div>
      ) : posts.length === 0 ? (
        <div className="p-4">
          <p className="text-lg">
            {shown === 'following'
              ? 'Nothing here yet. Log something, or follow people to see what they get up to.'
              : shown === 'near'
                ? `Nobody around ${profile.areaName} has logged anything yet.`
                : 'Nobody has logged anything yet. Go first.'}
          </p>
          <Link href="/search" className="btn btn-quiet mt-4">
            Find people
          </Link>
        </div>
      ) : (
        posts.map((post) => <Post key={post.id} post={post} />)
      )}
    </div>
  );
}
