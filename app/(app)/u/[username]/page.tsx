import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import AddWant from '@/components/AddWant';
import Avatar from '@/components/Avatar';
import BottomBar from '@/components/BottomBar';
import EntryList from '@/components/EntryList';
import Flip from '@/components/Flip';
import FollowButton from '@/components/FollowButton';
import KindSelect from '@/components/KindSelect';
import Pile from '@/components/Pile';
import Post from '@/components/Post';
import { Picture } from '@/components/Print';
import RichText from '@/components/RichText';
import SafetyMenu from '@/components/SafetyMenu';
import ShareButton from '@/components/ShareButton';
import WantRow from '@/components/WantRow';
import { unblockPerson } from '@/lib/actions/safety';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES, CATEGORY_LABEL, isCategory } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { countNew } from '@/lib/notifications';
import { findProfile, realMentions } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { visibleTo } from '@/lib/safety';
import { bestFirst, entrySelect, type Entry } from '@/lib/stack';
import { nameOf } from '@/lib/suggest/verbs';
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
        <h1 className="font-bold">You blocked @{profile.username}</h1>
        <p>You don&apos;t see each other&apos;s profile, posts or comments.</p>
        <div className="flex flex-wrap gap-x-5.5">
          <ActionButton action={unblockPerson.bind(null, profile.id)}>Unblock</ActionButton>
          <SafetyMenu kind="PERSON" targetId={profile.id} person={{ id: profile.id, username: profile.username }} isBlocked />
        </div>
      </div>
    );

  const between = (followerId: string, followingId: string) => (isMe ? null : getDb().follow.findUnique({ where: { followerId_followingId: { followerId, followingId } } }));
  const [following, followers, isFollowed, followsYou, mentions, entries, news] = await Promise.all([
    getDb().follow.count({ where: { followerId: profile.id, following: visibleTo(userId) } }),
    getDb().follow.count({ where: { followingId: profile.id, follower: visibleTo(userId) } }),
    between(userId, profile.id),
    between(profile.id, userId),
    realMentions([profile.bio]),
    getDb().experience.findMany({ where: { userId: profile.id }, select: entrySelect, orderBy: bestFirst }),
    isMe ? countNew(userId) : 0,
  ]);
  const shown = tab === 'posts' || tab === 'want' ? tab : 'ranking';
  const things = (count: number) => (count === 1 ? '1 thing' : `${count} things`);
  const kinds = CATEGORIES.flatMap((c) => {
    const count = entries.filter((entry) => entry.category === c).length;
    return count > 0 ? [{ value: c as string, label: `${CATEGORY_LABEL[c]} (${count})` }] : [];
  });
  const category = isCategory(kind) ? kind : null;
  // The best thing they have a photo of.
  const best = entries.find((entry) => entry.reaction === 'LIKED' && entry.photos.length > 0);

  const photo = profile.bannerUrl ?? best?.photos[0].url;

  /** Everything else about them. It is on the back of the photo, or takes its place. */
  const back = (
    <>
      <div className="truncate">
        <h1 className="inline font-bold">{name}</h1> <span className="text-mute">@{profile.username}</span>
      </div>
      {profile.areaName && <p className="truncate text-mute">{profile.areaName}</p>}
      {profile.bio && (
        <p className="line-clamp-3 [overflow-wrap:anywhere]">
          <RichText text={profile.bio} mentions={mentions} />
        </p>
      )}
      {profile.website && (
        <a href={profile.website} target="_blank" rel="noopener noreferrer nofollow ugc" className="link -my-2.5 max-w-full">
          <span className="truncate">{websiteLabel(profile.website)}</span>
        </a>
      )}
      <div className="flex flex-wrap gap-x-5.5">
        <Link href={`${base}/followers`} className="link">
          {followers} {followers === 1 ? 'follower' : 'followers'}
        </Link>
        <Link href={`${base}/following`} className="link">
          {following} following
        </Link>
        {entries.some((entry) => entry.photos.length > 0) && (
          <Link href={`${base}?tab=posts`} className="link">
            Photos
          </Link>
        )}
      </div>
    </>
  );
  const follow = <FollowButton targetUserId={profile.id} isFollowing={isFollowed !== null} followsYou={followsYou !== null} />;
  const actions = (
    <>
      {isMe && (
        <Link href="/settings" className="link">
          Edit
        </Link>
      )}
      <ShareButton path={base} title={`${name} on Stacks`}>
        Share<span className="sr-only"> this profile</span>
      </ShareButton>
      {!isMe && <SafetyMenu kind="PERSON" targetId={profile.id} person={{ id: profile.id, username: profile.username }} />}
    </>
  );

  return (
    <div className="page pt-3">
      <Pile under={Math.max(0, entries.length - 1)}>
        {photo ? (
          <Flip
            label={`${name}’s ${profile.bannerUrl || !best ? 'photo' : `best photo: ${nameOf(best.catalogKey, best.title)}`}`}
            photo={<Picture url={photo} alt="" date={profile.bannerUrl ? undefined : best?.experiencedAt} preload />}
            caption={
              <div className="flex min-h-11 items-center gap-3">
                {!isMe && profile.avatarUrl && <Avatar person={profile} />}
                <h1 className="min-w-0 flex-1 truncate font-bold">{name}</h1>
                {!isMe && follow}
              </div>
            }
            back={back}
            actions={actions}
          />
        ) : (
          <div className="paper px-5 pb-1.5 pt-4.5">
            {back}
            <div className="flex gap-5.5">
              {!isMe && follow}
              {actions}
            </div>
          </div>
        )}
      </Pile>

      <nav aria-label="Profile" className="mb-1 mt-5 flex flex-wrap gap-x-5.5">
        <div className="mr-auto">
          {shown === 'ranking' && kinds.length > 1 ? (
            <KindSelect base={base} value={category ?? ''} kinds={[{ value: '', label: things(entries.length) }, ...kinds]} />
          ) : (
            <Link href={base} aria-current={shown === 'ranking' ? 'page' : undefined} className="link aria-[current]:no-underline">
              {things(entries.length)}
            </Link>
          )}
        </div>
        <Link href={`${base}?tab=want`} aria-current={shown === 'want' ? 'page' : undefined} className="link aria-[current]:no-underline">
          Want to do
        </Link>
        {isMe && (
          <Link href="/activity" className={`link ${news > 0 ? 'font-bold' : ''}`}>
            {news > 0 ? `${news} new` : 'Activity'}
          </Link>
        )}
      </nav>
      {shown === 'posts' ? (
        <Posts userId={userId} profileId={profile.id} />
      ) : shown === 'want' ? (
        <>
          {isMe && <AddWant areaName={profile.areaName} />}
          <Wants userId={userId} profileId={profile.id} isMe={isMe} />
        </>
      ) : (
        <Ranking entries={category ? entries.filter((entry) => entry.category === category) : entries} isMe={isMe} />
      )}
      {isMe && <BottomBar href="/log">What did you do?</BottomBar>}
    </div>
  );
}

const Empty = ({ isMe = false }: { isMe?: boolean }) => <p>{isMe ? "What's the best thing you've ever done? Stack a few and find out." : 'Nothing stacked yet.'}</p>;

async function Posts({ userId, profileId }: { userId: string; profileId: string }) {
  const posts = await findPosts(userId, { userId: profileId });
  if (posts.length === 0) return <Empty />;
  return (
    <div className="mt-3 space-y-9.5">
      {posts.map((post) => (
        <Post key={post.id} post={post} />
      ))}
    </div>
  );
}

async function Wants({ userId, profileId, isMe }: { userId: string; profileId: string; isMe: boolean }) {
  const wants = await wantsOf(profileId, userId);
  if (wants.length === 0) return <p>{isMe ? 'Nothing on your list yet.' : 'Nothing on their list yet.'}</p>;
  return (
    <ul>
      {wants.map((want) => (
        <WantRow key={want.key} want={want} isMe={isMe} />
      ))}
    </ul>
  );
}

function Ranking({ entries, isMe }: { entries: Entry[]; isMe: boolean }) {
  if (entries.length === 0) return <Empty isMe={isMe} />;
  const unranked = entries.filter((entry) => entry.reaction === null);
  return (
    <>
      <EntryList entries={entries.filter((entry) => entry.reaction !== null)} isNumbered />
      {unranked.length > 0 && (
        <section className="mt-6">
          <h2 className="font-bold">Not ranked yet</h2>
          <EntryList entries={unranked} />
        </section>
      )}
    </>
  );
}
