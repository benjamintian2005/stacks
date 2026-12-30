import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Avatar from '@/components/Avatar';
import ChangeReaction from '@/components/ChangeReaction';
import CommentForm from '@/components/CommentForm';
import DeleteExperienceButton from '@/components/DeleteExperienceButton';
import Post from '@/components/Post';
import { requireUserId } from '@/lib/auth';
import { timeAgo } from '@/lib/dates';
import { getDb } from '@/lib/db';
import { findPosts } from '@/lib/posts';
import { thingHref } from '@/lib/suggest/link';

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
          select: { id: true, text: true, createdAt: true, user: { select: { username: true, displayName: true, avatarUrl: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  ]);
  if (!post || !extra) notFound();

  const isMine = post.user.id === userId;
  const total = post.score === null ? 0 : await getDb().experience.count({ where: { userId: post.user.id, reaction: { not: null } } });
  const { wins, losses } = extra._count;

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <Post post={post} open />

      <div className="border-b border-line px-4 pb-3">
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
      </div>

      <section id="comments" aria-label="Comments" className="p-4">
        {extra.comments.map((comment) => (
          <div key={comment.id} className="mb-4 flex gap-3">
            <Avatar person={comment.user} size="h-9 w-9 text-base" />
            <div className="min-w-0 flex-1">
              <p className="text-sm">
                <Link href={`/u/${comment.user.username}`} className="font-extrabold hover:underline">
                  {comment.user.displayName || comment.user.username}
                </Link>{' '}
                <span className="text-mute">
                  @{comment.user.username} · {timeAgo(comment.createdAt)}
                </span>
              </p>
              <p className="whitespace-pre-wrap leading-snug [overflow-wrap:anywhere]">{comment.text}</p>
            </div>
          </div>
        ))}
        <CommentForm experienceId={post.id} />
        {isMine && <DeleteExperienceButton experienceId={post.id} />}
      </section>
    </div>
  );
}
