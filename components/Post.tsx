import Image from 'next/image';
import Link from 'next/link';
import { MessageCircle } from 'lucide-react';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import LikeButton from '@/components/LikeButton';
import Picture from '@/components/Picture';
import RichText from '@/components/RichText';
import Score from '@/components/Score';
import WantButton from '@/components/WantButton';
import { formatDay, timeAgo } from '@/lib/dates';
import type { PostData } from '@/lib/posts';
import { thingHref } from '@/lib/suggest/link';
import { isActivity, sentence } from '@/lib/suggest/verbs';
import { canStillDo, planName } from '@/lib/suggest/wish';

const sameDay = (a: Date, b: Date) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);

/**
 * "Sam went skydiving in Monterey 9.2/10", then what they said about it. The whole post opens on a tap: the time
 * link covers it, and everything else that can be tapped sits above that.
 */
export default function Post({
  post,
  open = false,
  followFor,
}: {
  post: PostData;
  /** On its own page: nothing is cut short. */
  open?: boolean;
  /** Who is looking, on pages about one thing: there everyone did the same, so you can follow them instead. */
  followFor?: string;
}) {
  const { user, photos, _count: counts } = post;
  const postHref = `/experience/${post.id}`;
  const verb = sentence(post);
  // Where you went skydiving is part of what you did. Where a film was made is not.
  const place = isActivity(post.catalogKey) ? post.location?.split(',')[0].trim() : null;
  const canFollow = followFor !== undefined && followFor !== user.id;
  const Heading = open ? 'h1' : 'h2';
  const shown = open ? photos : photos.slice(0, 4);
  // A day off is normal: posts are timed in UTC, experiences by the day where they happened.
  const when = sameDay(post.createdAt, post.experiencedAt) || Math.abs(post.createdAt.getTime() - post.experiencedAt.getTime()) < 2 * 86_400_000 ? null : formatDay(post.experiencedAt);

  return (
    <article className={`relative flex gap-3 px-4 py-3 ${open ? '' : 'border-b border-line'}`}>
      <Link href={`/u/${user.username}`} tabIndex={-1} aria-hidden className="relative z-10 h-11">
        <Avatar person={user} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex gap-3">
          <div className="min-w-0 flex-1">
            <Heading className={open ? 'text-xl leading-snug' : 'text-[1.0625rem] leading-snug'}>
              <Link href={`/u/${user.username}`} className="relative z-10 font-extrabold hover:underline">
                {user.displayName || user.username}
              </Link>{' '}
              {verb && <span className="text-mute">{verb} </span>}
              {post.catalogKey ? (
                <Link href={thingHref(post.catalogKey)} className="relative z-10 font-extrabold hover:underline">
                  {post.title}
                </Link>
              ) : (
                <span className="font-extrabold">{post.title}</span>
              )}
              {place && <span className="text-mute"> in {place}</span>}
              {post.score !== null && (
                <span className="whitespace-nowrap">
                  {' '}
                  <Score value={post.score} size={open ? 'row' : 'inline'} />
                  <span aria-hidden className="text-mute">/10</span>
                </span>
              )}
            </Heading>
            <p className="mt-0.5 text-sm text-mute">
              @{user.username} ·{' '}
              {open ? (
                timeAgo(post.createdAt)
              ) : (
                <Link href={postHref} aria-label={`Open post, ${timeAgo(post.createdAt)}`} className="after:absolute after:inset-0">
                  {timeAgo(post.createdAt)}
                </Link>
              )}
              {[when, place && (!open || place === post.location) ? null : post.location].filter(Boolean).map((part) => ` · ${part}`)}
            </p>
          </div>
          {post.catalogKey && followFor === undefined && <Picture category={post.category} url={post.pictureUrl} size="h-16 w-12" />}
        </div>

        {post.description && (
          <p className={`mt-2 whitespace-pre-wrap text-[1.0625rem] leading-snug [overflow-wrap:anywhere] ${open ? '' : 'line-clamp-6'}`}>
            <RichText text={post.description} mentions={post.mentions} />
          </p>
        )}

        {shown.length > 0 && (
          <div className={`mt-3 grid gap-0.5 overflow-hidden rounded-xl ${shown.length > 1 ? 'grid-cols-2' : ''}`}>
            {shown.map((photo, i) => (
              <div key={photo.id} className={`relative bg-line ${shown.length === 1 ? 'aspect-[4/3]' : 'aspect-square'}`}>
                <Image src={photo.url} alt={`Photo ${i + 1} of ${photos.length}, ${post.title}`} fill sizes="(min-width: 640px) 540px, 85vw" className="object-cover" />
              </div>
            ))}
          </div>
        )}

        <div className="-mb-2 -ml-2.5 mt-1 flex items-center gap-3 text-mute">
          <span className="relative z-10">
            <LikeButton experienceId={post.id} count={counts.likes} liked={post.likes.length > 0} />
          </span>
          <Link href={`${postHref}#comments`} aria-label={`Comments, ${counts.comments} so far`} className="relative z-10 flex min-h-11 min-w-11 items-center gap-1.5 px-2.5 font-semibold">
            <MessageCircle className="h-5 w-5" aria-hidden />
            {counts.comments > 0 && counts.comments}
          </Link>
          {followFor === undefined && post.wanted !== null && post.catalogKey && canStillDo(post.catalogKey) && (
            <span className="relative z-10">
              <WantButton
                small
                initial={post.wanted}
                name={planName(post.catalogKey, post.title)}
                thing={{ key: post.catalogKey, title: post.title, detail: '', verb: post.verb, category: post.category, location: null }}
              />
            </span>
          )}
          {canFollow ? (
            <span className="relative z-10 ml-auto">
              <FollowButton targetUserId={user.id} isFollowing={user.followers.length > 0} small />
            </span>
          ) : (
            followFor === undefined &&
            post.others > 0 &&
            post.catalogKey && (
              <Link href={thingHref(post.catalogKey)} className="relative z-10 ml-auto flex min-h-11 items-center text-right text-sm font-semibold">
                {post.others === 1 ? '1 other did this' : `${post.others} others did this`}
              </Link>
            )
          )}
        </div>
      </div>
    </article>
  );
}
