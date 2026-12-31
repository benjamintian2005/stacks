import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Caption, { whatOf, whoseIs } from '@/components/Caption';
import ChangeReaction from '@/components/ChangeReaction';
import Comments from '@/components/Comments';
import DeleteExperienceButton from '@/components/DeleteExperienceButton';
import LikeButton from '@/components/LikeButton';
import Print, { Picture } from '@/components/Print';
import RichText from '@/components/RichText';
import SafetyMenu from '@/components/SafetyMenu';
import ShareButton from '@/components/ShareButton';
import { requireUserId } from '@/lib/auth';
import { formatDay, timeAgo } from '@/lib/dates';
import { getDb } from '@/lib/db';
import { realMentions } from '@/lib/people';
import { findPosts } from '@/lib/posts';
import { visibleTo } from '@/lib/safety';
import { nameOf } from '@/lib/suggest/verbs';

export const metadata: Metadata = { title: 'Post' };

/** Both sides at once: the print, and under it what is written on the back. */
export default async function ExperiencePage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();

  const [[post], extra] = await Promise.all([
    findPosts(userId, { id: experienceId }, 1),
    getDb().experience.findUnique({
      where: { id: experienceId },
      select: {
        rankOrder: true,
        comments: {
          where: { user: visibleTo(userId) },
          select: { id: true, text: true, createdAt: true, user: { select: { id: true, username: true, displayName: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    }),
  ]);
  if (!post || !extra) notFound();

  const { isMine, user, photos } = post;
  const total = post.score === null ? 0 : await getDb().experience.count({ where: { userId: user.id, reaction: { not: null } } });
  const likes = post._count.likes;
  const label = `${whoseIs(post)} ${whatOf(post)}`;

  return (
    <div className="page">
      <Print
        photo={
          photos.length > 0 && (
            <div className="space-y-2.5">
              {photos.map((photo, i) => (
                <Picture key={photo.id} url={photo.url} alt={photos.length > 1 ? `Photo ${i + 1} of ${photos.length}: ${label}` : `Photo: ${label}`} date={post.experiencedAt} preload={i === 0} />
              ))}
            </div>
          )
        }
      >
        <Caption post={post} open>
          <p className="text-mute">
            {[formatDay(post.experiencedAt), post.location].filter(Boolean).join(', ')}.{' '}
            {post.score !== null && (
              <Link href={`/u/${user.username}`} className="whitespace-nowrap underline underline-offset-3">
                No. {(extra.rankOrder ?? 0) + 1} of {total}
              </Link>
            )}
          </p>
        </Caption>
      </Print>

      <section id="comments" aria-label="What is written on the back" className="paper mt-5 px-4 py-4">
        {post.description && (
          <p className="mb-2 whitespace-pre-wrap [overflow-wrap:anywhere]">
            <RichText text={post.description} mentions={post.mentions} />
          </p>
        )}
        <div className="flex gap-5.5">
          <LikeButton experienceId={post.id} count={likes} liked={post.likes.length > 0} />
          {likes > 0 && (
            <Link href={`/experience/${post.id}/likes`} className="link text-mute">
              Who liked it
            </Link>
          )}
        </div>
        <Comments
          experienceId={post.id}
          comments={extra.comments.map(({ createdAt, ...comment }) => ({ ...comment, when: timeAgo(createdAt) }))}
          me={userId}
          isMine={isMine}
          mentions={await realMentions(extra.comments.map((comment) => comment.text))}
        />
      </section>

      {isMine && <ChangeReaction key={post.reaction} experienceId={post.id} reaction={post.reaction} />}
      <div className="mt-2 flex flex-wrap gap-x-5.5">
        {isMine && (
          <Link href={`/experience/${post.id}/edit`} className="link">
            Edit
          </Link>
        )}
        <ShareButton path={`/experience/${post.id}`} title={`${user.displayName || user.username}: ${nameOf(post.catalogKey, post.title)}`}>
          Share
        </ShareButton>
        {isMine ? <DeleteExperienceButton experienceId={post.id} /> : <SafetyMenu kind="POST" targetId={post.id} person={{ id: user.id, username: user.username }} leave />}
      </div>
    </div>
  );
}
