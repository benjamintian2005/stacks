import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CalendarDays, Link2, MapPin } from 'lucide-react';
import ActionButton from '@/components/ActionButton';
import AddWant from '@/components/AddWant';
import Avatar, { personColor } from '@/components/Avatar';
import EntryList from '@/components/EntryList';
import FollowButton from '@/components/FollowButton';
import Post from '@/components/Post';
import RichText from '@/components/RichText';
import SafetyMenu from '@/components/SafetyMenu';
import ShareButton from '@/components/ShareButton';
import Tabs from '@/components/Tabs';
import WantRow from '@/components/WantRow';
import { unblockPerson } from '@/lib/actions/safety';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES, CATEGORY_LABEL, isCategory } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { findProfile, realMentions } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { visibleTo } from '@/lib/safety';
import { bestFirst, entrySelect } from '@/lib/stack';
import { picturesFor } from '@/lib/things';
import { wantsOf } from '@/lib/wants';
import { websiteLabel } from '@/lib/website';

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ tab?: string; kind?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}

/** A person: their ranking, and everything they posted. */
export default async function ProfilePage({ params, searchParams }: Props) {
  const { username } = await params;
  const { tab, kind } = await searchParams;
  const userId = await requireUserId();
  const profile = await findProfile(username, userId);
  if (!profile) notFound();

  const isMe = profile.id === userId;
  const base = `/u/${profile.username}`;
  const name = profile.displayName || profile.username;
  if (profile.isBlocked)
    return (
      <div className="page">
        <h1 className="title text-3xl">You blocked @{profile.username}</h1>
        <p className="mt-2 text-lg">You don&apos;t see each other&apos;s profile, posts or comments.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <ActionButton action={unblockPerson.bind(null, profile.id)} className="btn btn-main">
            Unblock
          </ActionButton>
          <SafetyMenu kind="PERSON" targetId={profile.id} person={{ id: profile.id, username: profile.username }} isBlocked className="btn btn-quiet px-3" />
        </div>
      </div>
    );

  const between = (followerId: string, followingId: string) => (isMe ? null : getDb().follow.findUnique({ where: { followerId_followingId: { followerId, followingId } } }));
  const [stacked, following, followers, isFollowed, followsYou, mentions] = await Promise.all([
    getDb().experience.count({ where: { userId: profile.id } }),
    getDb().follow.count({ where: { followerId: profile.id, following: visibleTo(userId) } }),
    getDb().follow.count({ where: { followingId: profile.id, follower: visibleTo(userId) } }),
    between(userId, profile.id),
    between(profile.id, userId),
    realMentions([profile.bio]),
  ]);
  const joined = profile.createdAt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fact = 'flex min-w-0 items-center gap-1.5';

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <div className={`relative aspect-[3/1] ${personColor(profile.username, 3)}`}>
        {profile.bannerUrl && <Image src={profile.bannerUrl} alt="" fill priority sizes="(min-width: 640px) 640px, 100vw" className="object-cover" />}
      </div>
      <div className="px-4 pb-4">
        <div className="flex items-start justify-between gap-3">
          <span className="relative -mt-12 shrink-0 rounded-full border-4 border-ground">
            <Avatar person={profile} size="h-24 w-24 text-5xl" />
          </span>
          <div className="flex flex-wrap justify-end gap-2 pt-3">
            {isMe ? (
              <Link href="/settings" className="btn btn-quiet min-h-11 px-4">
                Edit profile
              </Link>
            ) : (
              <FollowButton targetUserId={profile.id} isFollowing={isFollowed !== null} followsYou={followsYou !== null} />
            )}
            <ShareButton path={base} title={`${name} on Stacks`} className="btn btn-quiet min-h-11 px-3">
              <span className="sr-only">Share this profile</span>
            </ShareButton>
            {!isMe && <SafetyMenu kind="PERSON" targetId={profile.id} person={{ id: profile.id, username: profile.username }} className="btn btn-quiet min-h-11 px-3" />}
          </div>
        </div>
        <h1 className="title mt-2 text-3xl">{name}</h1>
        <p className="text-mute">
          @{profile.username}{' '}
          {followsYou && <span className="ml-1 rounded bg-line px-1.5 py-0.5 text-xs font-bold text-ink">Follows you</span>}
        </p>
        {profile.bio && (
          <p className="mt-3 whitespace-pre-wrap text-[1.0625rem] leading-snug [overflow-wrap:anywhere]">
            <RichText text={profile.bio} mentions={mentions} />
          </p>
        )}
        {isMe && !profile.bio && (
          <Link href="/settings" className="mt-1 inline-flex min-h-11 items-center font-bold underline underline-offset-4">
            Say something about yourself
          </Link>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-mute">
          {profile.areaName && (
            <span className={fact}>
              <MapPin className="h-4 w-4 shrink-0" aria-hidden /> {profile.areaName}
            </span>
          )}
          {profile.website && (
            <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow ugc" className={`${fact} min-h-11 font-bold text-ink underline underline-offset-4`}>
              <Link2 className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">{websiteLabel(profile.website)}</span>
            </a>
          )}
          <span className={fact}>
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden /> Joined {joined}
          </span>
        </div>
        <p className="mt-1 flex flex-wrap items-center gap-x-4 text-mute">
          <span>
            <b className="tabular-nums text-ink">{stacked}</b> stacked
          </span>
          <Link href={`${base}/following`} className="flex min-h-11 items-center gap-1 hover:underline">
            <b className="tabular-nums text-ink">{following}</b> following
          </Link>
          <Link href={`${base}/followers`} className="flex min-h-11 items-center gap-1 hover:underline">
            <b className="tabular-nums text-ink">{followers}</b> {followers === 1 ? 'follower' : 'followers'}
          </Link>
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
