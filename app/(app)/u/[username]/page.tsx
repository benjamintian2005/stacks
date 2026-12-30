import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import AddWant from '@/components/AddWant';
import Avatar from '@/components/Avatar';
import EntryList from '@/components/EntryList';
import FollowButton from '@/components/FollowButton';
import Post from '@/components/Post';
import Tabs from '@/components/Tabs';
import WantRow from '@/components/WantRow';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES, CATEGORY_LABEL, isCategory } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { findPosts } from '@/lib/posts';
import { bestFirst, entrySelect } from '@/lib/stack';
import { picturesFor } from '@/lib/things';
import { wantsOf } from '@/lib/wants';

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string; kind?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}

/** A person: their ranking, and everything they posted. */
export default async function ProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  const { tab, kind } = await searchParams;
  const userId = await requireUserId();
  const profile = await getDb().profile.findUnique({
    where: { username },
    include: { _count: { select: { experiences: true, followers: true, following: true } } },
  });
  if (!profile) notFound();

  const isMe = profile.id === userId;
  const base = `/u/${profile.username}`;
  const followed = isMe
    ? null
    : await getDb().follow.findUnique({ where: { followerId_followingId: { followerId: userId, followingId: profile.id } } });
  const counts = [
    [profile._count.experiences, 'stacked'],
    [profile._count.following, 'following'],
    [profile._count.followers, profile._count.followers === 1 ? 'follower' : 'followers'],
  ] as const;

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <Avatar person={profile} size="h-20 w-20 text-4xl" />
          {isMe ? (
            <Link href="/settings" className="btn btn-quiet shrink-0">
              Settings
            </Link>
          ) : (
            <FollowButton targetUserId={profile.id} initialIsFollowing={!!followed} />
          )}
        </div>
        <h1 className="title mt-3 text-3xl">{profile.displayName || profile.username}</h1>
        <p className="text-mute">{[`@${profile.username}`, profile.areaName].filter(Boolean).join(' · ')}</p>
        {profile.bio && <p className="mt-2 whitespace-pre-wrap text-[1.0625rem] leading-snug">{profile.bio}</p>}
        <p className="mt-2 flex flex-wrap gap-x-4 text-mute">
          {counts.map(([count, label]) => (
            <span key={label}>
              <b className="tabular-nums text-ink">{count}</b> {label}
            </span>
          ))}
        </p>
      </div>

      <Tabs
        label="Profile"
        tabs={[
          { href: base, label: 'Ranking', active: tab !== 'posts' && tab !== 'want' },
          { href: `${base}?tab=posts`, label: 'Posts', active: tab === 'posts' },
          { href: `${base}?tab=want`, label: 'Want to do', active: tab === 'want' },
        ]}
      />
      {tab === 'posts' ? (
        <Posts userId={userId} profileId={profile.id} />
      ) : tab === 'want' ? (
        <>
          {isMe && <AddWant areaName={profile.areaName} />}
          <Wants userId={userId} profileId={profile.id} isMe={isMe} />
        </>
      ) : (
        <Ranking profileId={profile.id} base={base} kind={kind} isMe={isMe} />
      )}
    </div>
  );
}

const Empty = ({ isMe = false }: { isMe?: boolean }) => (
  <div className="p-4">
    <p className="text-lg">{isMe ? "What's the best thing you've ever done? Stack a few and find out." : 'Nothing stacked yet.'}</p>
    {isMe && (
      <Link href="/log" className="btn btn-main mt-4">
        Stack the first one
      </Link>
    )}
  </div>
);

async function Posts({ userId, profileId }: { userId: string; profileId: string }) {
  const posts = await findPosts(userId, { userId: profileId });
  return posts.length === 0 ? <Empty /> : posts.map((post) => <Post key={post.id} post={post} />);
}

async function Wants({ userId, profileId, isMe }: { userId: string; profileId: string; isMe: boolean }) {
  const wants = await wantsOf(profileId, userId);
  if (wants.length === 0) return <p className="p-4 text-lg">{isMe ? 'Nothing on your list yet. Add something above, or tap the bookmark on a post.' : 'Nothing on their list yet.'}</p>;
  return (
    <ul className="px-4 pb-6">
      {wants.map((want) => (
        <WantRow key={want.key} want={want} isMe={isMe} />
      ))}
    </ul>
  );
}

async function Ranking({ profileId, base, kind, isMe }: { profileId: string; base: string; kind?: string; isMe: boolean }) {
  const all = await getDb().experience.findMany({ where: { userId: profileId }, select: entrySelect, orderBy: bestFirst });
  if (all.length === 0) return <Empty isMe={isMe} />;

  const category = isCategory(kind) ? kind : null;
  const shown = category ? all.filter((entry) => entry.category === category) : all;
  const ranked = shown.filter((entry) => entry.reaction !== null);
  const unranked = shown.filter((entry) => entry.reaction === null);
  const kinds = CATEGORIES.filter((c) => all.some((entry) => entry.category === c));
  const pictures = await picturesFor(shown.map((entry) => entry.catalogKey));

  return (
    <div className="px-4 pb-6">
      {kinds.length > 1 && (
        <nav aria-label="Filter by kind" className="-mx-4 flex gap-1 overflow-x-auto px-4 py-2 text-sm">
          {[null, ...kinds].map((c) => (
            <Link
              key={c ?? 'all'}
              href={c ? `${base}?kind=${c}` : base}
              aria-current={category === c ? 'true' : undefined}
              className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 font-semibold ${category === c ? 'bg-ink text-ground' : 'text-mute'}`}
            >
              {c === null ? 'Everything' : c === 'OTHER' ? 'Other' : CATEGORY_LABEL[c]}
            </Link>
          ))}
        </nav>
      )}
      <EntryList entries={ranked} places={new Map(ranked.map((entry, i) => [entry.id, i + 1]))} pictures={pictures} />
      {unranked.length > 0 && (
        <section className="mt-8">
          <h2 className="title mb-1 text-2xl">Not ranked yet</h2>
          <EntryList entries={unranked} pictures={pictures} />
        </section>
      )}
    </div>
  );
}
