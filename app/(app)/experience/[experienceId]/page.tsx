import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ChangeReaction from '@/components/ChangeReaction';
import Comments from '@/components/Comments';
import DeleteExperienceButton from '@/components/DeleteExperienceButton';
import Post from '@/components/Post';
import SafetyMenu from '@/components/SafetyMenu';
import ShareButton from '@/components/ShareButton';
import { requireUserId } from '@/lib/auth';
import { timeAgo } from '@/lib/dates';
import { getDb } from '@/lib/db';
import { realMentions } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { visibleTo } from '@/lib/safety';
import { thingHref } from '@/lib/suggest/link';
import { nameOf } from '@/lib/suggest/verbs';

export const metadata: Metadata = { title: 'Post' };

export default async function ExperiencePage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();

  const [[post], extra] = await Promise.all([
    findPosts(userId, { id: experienceId }, 1),
    getDb().experience.findUnique({
      where: { id: experienceId },
      select: {
        rankOrder: true,
        _count: { select: { wins: true, losses: true } },
        comments: {
          where: { user: visibleTo(userId) },
          select: { id: true, text: true, createdAt: true, user: { select: { id: true, username: true, displayName: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  ]);
  if (!post || !extra) notFound();

  const isMine = post.user.id === userId;
  const total = post.score === null ? 0 : await getDb().experience.count({ where: { userId: post.user.id, reaction: { not: null } } });
  const { wins, losses } = extra._count;
  const likes = post._count.likes;

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <Post post={post} open />

      <div className="border-b border-line px-4 pb-3">
        {likes > 0 && (
          <Link href={`/experience/${post.id}/likes`} className="flex min-h-11 items-center font-bold underline underline-offset-4">
            {likes === 1 ? '1 like' : `${likes} likes`}
          </Link>
        )}
        {post.score !== null && (
          <p className="text-mute">
            <Link href={`/u/${post.user.username}`} className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">
              #{(extra.rankOrder ?? 0) + 1} of {total} in {isMine ? 'your' : 'their'} ranking
            </Link>
            {wins + losses > 0 && `, won ${wins} of ${wins + losses} ${wins + losses === 1 ? 'matchup' : 'matchups'}`}
          </p>
        )}
        {post.catalogKey && (
          <Link href={thingHref(post.catalogKey)} className="flex min-h-11 items-center font-bold underline underline-offset-4">
            {post.others === 0 ? `${isMine ? 'You are' : 'They are'} the first to do this` : `${isMine ? 'You' : 'They'} and ${post.others === 1 ? '1 other' : `${post.others} others`} did this`}
          </Link>
        )}
        {isMine && <ChangeReaction key={post.reaction} experienceId={post.id} reaction={post.reaction} />}
        <div className="mt-2 flex flex-wrap gap-2">
          {isMine && (
            <Link href={`/experience/${post.id}/edit`} className="btn btn-quiet min-h-11 px-4 text-sm">
              Edit
            </Link>
          )}
          <ShareButton path={`/experience/${post.id}`} title={`${post.user.displayName || post.user.username}: ${nameOf(post.catalogKey, post.title)}`} className="btn btn-quiet min-h-11 px-4 text-sm">
            Share
          </ShareButton>
          {!isMine && <SafetyMenu kind="POST" targetId={post.id} person={{ id: post.user.id, username: post.user.username }} leave className="btn btn-quiet min-h-11 px-3" />}
        </div>
      </div>

      <section id="comments" aria-label="Comments" className="p-4">
        <Comments
          experienceId={post.id}
          comments={extra.comments.map(({ createdAt, ...comment }) => ({ ...comment, when: timeAgo(createdAt) }))}
          me={userId}
          isMine={isMine}
          mentions={await realMentions(extra.comments.map((comment) => comment.text))}
        />
        {isMine && <DeleteExperienceButton experienceId={post.id} />}
      </section>
    </div>
  );
}
