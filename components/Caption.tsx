import Link from 'next/link';
import type { PostData } from '@/lib/posts';
import { thingHref } from '@/lib/suggest/link';
import { isActivity, sentence } from '@/lib/suggest/verbs';

/** "Priya", or "You". */
export const whoseIs = (post: PostData) => (post.isMine ? 'You' : post.user.displayName || post.user.username);

/** "hiked Mission Peak in Fremont". Where you went skydiving is part of what you did. Where a film was made is not. */
export function whatOf(post: PostData): string {
  const place = isActivity(post.catalogKey) ? post.location?.split(',')[0].trim() : null;
  return [sentence(post), post.title, place && `in ${place}`].filter(Boolean).join(' ');
}

function othersToo({ others, youToo }: PostData): string {
  if (youToo) return others === 1 ? 'You did too' : `You and ${others - 1} ${others === 2 ? 'other' : 'others'} did too`;
  return `${others} ${others === 1 ? 'other' : 'others'} did too`;
}

/**
 * What is written on a print: "Priya hiked Mission Peak    8.8", then who else did. Anything more goes in between.
 * On its own page, `open`, it doesn't lead to itself. With `covers`, all of the paper leads there.
 */
export default function Caption({ post, open = false, covers = false, children }: { post: PostData; open?: boolean; covers?: boolean; children?: React.ReactNode }) {
  const Heading = open ? 'h1' : 'h2';
  return (
    <>
      <div className="flex gap-3">
        <Heading className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <Link href={`/u/${post.user.username}`} className="relative z-10 hover:underline">
            {whoseIs(post)}
          </Link>{' '}
          {open ? (
            whatOf(post)
          ) : (
            <Link href={`/experience/${post.id}`} className={`hover:underline ${covers ? 'after:absolute after:inset-0' : ''}`}>
              {whatOf(post)}
            </Link>
          )}
        </Heading>
        {post.score !== null && (
          <span className="tabular-nums">
            {post.score.toFixed(1)}
            <span className="sr-only"> out of 10</span>
          </span>
        )}
      </div>
      {children}
      {post.catalogKey && (post.others > 0 || open) && (
        <Link href={thingHref(post.catalogKey)} className="link relative z-10 -my-2.5 text-mute">
          {post.others > 0 ? othersToo(post) : 'First to do this'}
        </Link>
      )}
    </>
  );
}
