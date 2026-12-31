import Link from 'next/link';
import Caption, { whatOf, whoseIs } from '@/components/Caption';
import Flip from '@/components/Flip';
import LikeButton from '@/components/LikeButton';
import Pile from '@/components/Pile';
import Print, { Picture } from '@/components/Print';
import RichText from '@/components/RichText';
import { formatDay } from '@/lib/dates';
import type { PostData } from '@/lib/posts';

/**
 * One piece of paper for each post, on top of one more for everyone else who did the same. What they did is written
 * under the photo; the note, likes and comments are on the back. Without a photo the note is on the front as well.
 */
export default function Post({ post, isFirst = false }: { post: PostData; /** On top of the page, so its photo comes first. */ isFirst?: boolean }) {
  const [photo] = post.photos;

  return (
    <article>
      <Pile under={post.others}>
        {photo ? (
          <Flip
            label={`Photo: ${whoseIs(post)} ${whatOf(post)}, ${formatDay(post.experiencedAt)}`}
            photo={<Picture url={photo.url} alt="" date={post.experiencedAt} preload={isFirst} />}
            caption={<Caption post={post} />}
            back={<Back post={post} />}
            actions={
              <>
                <LikeButton experienceId={post.id} count={post._count.likes} liked={post.likes.length > 0} />
                <Link href={`/experience/${post.id}#comments`} className="link">
                  Write
                </Link>
              </>
            }
          />
        ) : (
          <Print>
            <Caption post={post} covers>
              {post.description && (
                <p className="my-2 line-clamp-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                  <RichText text={post.description} mentions={post.mentions} />
                </p>
              )}
            </Caption>
          </Print>
        )}
      </Pile>
    </article>
  );
}

function Back({ post }: { post: PostData }) {
  const { photos, comments, _count: counts } = post;
  const more = [photos.length > 1 && `${photos.length} photos`, counts.comments > comments.length && `${counts.comments} comments`].filter(Boolean).join(', ');
  return (
    <div className="space-y-2">
      {post.description && (
        <p className="line-clamp-3 [overflow-wrap:anywhere]">
          <RichText text={post.description} mentions={post.mentions} />
        </p>
      )}
      {comments.toReversed().map((comment) => (
        <p key={comment.id} className="truncate text-mute">
          {comment.user.displayName || comment.user.username}: {comment.text}
        </p>
      ))}
      {more && (
        <Link href={`/experience/${post.id}`} className="link -my-2.5">
          {more}
        </Link>
      )}
    </div>
  );
}
