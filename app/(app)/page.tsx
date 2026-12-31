import Link from 'next/link';
import AreaPicker from '@/components/AreaPicker';
import BottomBar from '@/components/BottomBar';
import Post from '@/components/Post';
import { requireProfile } from '@/lib/auth';
import { followedBy, livesNear } from '@/lib/people';
import { findPosts } from '@/lib/posts';

const OTHERS = [
  { tab: 'following', label: 'People you follow' },
  { tab: 'near', label: 'Near you' },
  { tab: 'everyone', label: 'Everyone' },
];

/** What the people you follow did. The end of the page leads to everyone else's. */
export default async function HomePage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const profile = await requireProfile();
  const { tab } = await searchParams;
  const following = await followedBy(profile.id);
  // With nobody to follow yet, your own posts alone would make a sad first screen.
  const shown = OTHERS.find((other) => other.tab === tab)?.tab ?? (following.length > 0 ? 'following' : 'everyone');

  const near = livesNear(profile);
  const posts =
    shown === 'following'
      ? await findPosts(profile.id, { userId: { in: [...following, profile.id] } })
      : shown === 'near'
        ? near && (await findPosts(profile.id, { user: near }))
        : await findPosts(profile.id, {});

  return (
    <div className="page pt-3">
      <h1 className="sr-only">{OTHERS.find((other) => other.tab === shown)?.label}</h1>
      {posts === null ? (
        <AreaPicker current={null} />
      ) : posts.length === 0 ? (
        <p>
          {shown === 'following'
            ? 'Nothing here yet. Stack something, or find people to follow under Search.'
            : shown === 'near'
              ? `Nobody around ${profile.areaName} has stacked anything yet.`
              : 'Nobody has stacked anything yet. Go first.'}
        </p>
      ) : (
        <div className="space-y-9.5">
          {posts.map((post, i) => (
            <Post key={post.id} post={post} isFirst={i === 0} />
          ))}
        </div>
      )}
      <nav aria-label="Whose posts" className="mt-9.5 flex flex-wrap gap-x-5.5">
        {OTHERS.filter((other) => other.tab !== shown).map((other) => (
          <Link key={other.tab} href={`/?tab=${other.tab}`} className="link">
            {other.label}
          </Link>
        ))}
      </nav>
      <BottomBar href="/log">What did you do?</BottomBar>
    </div>
  );
}
