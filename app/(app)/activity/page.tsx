import type { Metadata } from 'next';
import Link from 'next/link';
import Avatar from '@/components/Avatar';
import FollowButton from '@/components/FollowButton';
import MarkActivitySeen from '@/components/MarkActivitySeen';
import ShareButton from '@/components/ShareButton';
import { requireProfile } from '@/lib/auth';
import { timeAgo } from '@/lib/dates';
import { notificationsOf, type NotificationData } from '@/lib/notifications';
import { countCases } from '@/lib/safety';
import { isActivity, nameOf, sentence } from '@/lib/suggest/verbs';

export const metadata: Metadata = { title: 'Activity' };

/** What happened, as the rest of a sentence that starts with a name. */
function story({ type, experience }: NotificationData): string {
  const name = experience ? `“${nameOf(experience.catalogKey, experience.title)}”` : '';
  switch (type) {
    case 'LIKED':
      return `liked ${name}`;
    case 'COMMENTED':
      return `commented on ${name}`;
    case 'MENTIONED':
      return `mentioned you in ${name}`;
    case 'FOLLOWED':
      return 'followed you';
    case 'DID_TOO': {
      const place = experience && isActivity(experience.catalogKey) ? experience.location?.split(',')[0].trim() : null;
      return `also ${experience ? [sentence(experience), experience.title].filter(Boolean).join(' ') : 'did that'}${place ? ` in ${place}` : ''}`;
    }
  }
}

export default async function ActivityPage() {
  const me = await requireProfile();
  const [notifications, cases, newCases] = await Promise.all([notificationsOf(me.id), me.isModerator ? countCases() : 0, me.isModerator ? countCases(me.activitySeenAt) : 0]);
  const isNew = ({ createdAt }: NotificationData) => createdAt > me.activitySeenAt;

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <h1 className="title border-b border-line p-4 text-4xl">Activity</h1>
      {(newCases > 0 || notifications.some(isNew)) && <MarkActivitySeen />}
      {cases > 0 && (
        <Link href="/reports" className="flex min-h-14 items-center border-b border-line px-4 font-bold underline underline-offset-4">
          {cases === 1 ? '1 report to look at' : `${cases} reports to look at`}
        </Link>
      )}
      <ul>
        {notifications.map((notification) => {
          const { id, actor, type, experience, comment } = notification;
          const said = comment?.text ?? (type === 'MENTIONED' ? experience?.description : null);
          return (
            <li key={id} className="relative flex gap-3 border-b border-line px-4 py-3">
              <Link href={`/u/${actor.username}`} tabIndex={-1} aria-hidden className="relative z-10 h-11">
                <Avatar person={actor} />
              </Link>
              <div className="min-w-0 flex-1">
                <p className="leading-snug">
                  <Link href={`/u/${actor.username}`} className="relative z-10 font-extrabold hover:underline">
                    {actor.displayName || actor.username}
                  </Link>{' '}
                  <Link href={experience ? `/experience/${experience.id}${comment ? '#comments' : ''}` : `/u/${actor.username}`} className="after:absolute after:inset-0">
                    {story(notification)}
                  </Link>
                </p>
                {said && <p className="mt-0.5 line-clamp-2 text-mute [overflow-wrap:anywhere]">{said}</p>}
                <p className="mt-0.5 text-sm text-mute">
                  {timeAgo(notification.createdAt)}{' '}
                  {isNew(notification) && <b className="ml-1 rounded bg-liked px-1.5 py-0.5 text-xs font-extrabold text-slab">New</b>}
                </p>
              </div>
              {type === 'FOLLOWED' && (
                <span className="relative z-10 self-center">
                  <FollowButton targetUserId={actor.id} isFollowing={actor.followers.length > 0} followsYou small />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {notifications.length === 0 && (
        <div className="p-4">
          <p className="text-lg">Nothing yet. You will see it here when people like, comment, follow you, or do something you did.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <ShareButton path={`/u/${me.username}`} title={`${me.displayName || me.username} on Stacks`} className="btn btn-main">
              Share your profile
            </ShareButton>
          </div>
        </div>
      )}
    </div>
  );
}
