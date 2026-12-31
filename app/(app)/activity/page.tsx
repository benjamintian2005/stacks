import type { Metadata } from 'next';
import Link from 'next/link';
import FollowButton from '@/components/FollowButton';
import MarkActivitySeen from '@/components/MarkActivitySeen';
import { PushPrompt } from '@/components/PushSwitch';
import ShareButton from '@/components/ShareButton';
import { requireProfile } from '@/lib/auth';
import { timeAgo } from '@/lib/dates';
import { notificationsOf, quoteOf, storyOf, urlOf, type NotificationData } from '@/lib/notifications';
import { pushPublicKey } from '@/lib/push';
import { countCases } from '@/lib/safety';

export const metadata: Metadata = { title: 'Activity' };

export default async function ActivityPage() {
  const me = await requireProfile();
  const [notifications, cases, newCases] = await Promise.all([notificationsOf(me.id), me.isModerator ? countCases() : 0, me.isModerator ? countCases(me.activitySeenAt) : 0]);
  const publicKey = pushPublicKey();
  const isNew = ({ createdAt }: NotificationData) => createdAt > me.activitySeenAt;

  return (
    <div className="page">
      <h1 className="font-bold">Activity</h1>
      {(newCases > 0 || notifications.some(isNew)) && <MarkActivitySeen />}
      {publicKey && <PushPrompt publicKey={publicKey} user={me.id} />}
      {cases > 0 && (
        <Link href="/reports" className="link">
          {cases === 1 ? '1 report to look at' : `${cases} reports to look at`}
        </Link>
      )}
      <ul>
        {notifications.map((notification) => {
          const { id, actor, type } = notification;
          const said = quoteOf(notification);
          return (
            <li key={id} className="flex gap-4 border-b border-line">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <Link href={urlOf(notification)} className="block py-3">
                  {isNew(notification) && <b>New: </b>}
                  {actor.displayName || actor.username} {storyOf(notification)}
                  {said && <span className="line-clamp-2 text-mute">{said}</span>}
                </Link>
                {type === 'FOLLOWED' && (
                  <div className="-mt-3">
                    <FollowButton targetUserId={actor.id} isFollowing={actor.followers.length > 0} followsYou />
                  </div>
                )}
              </div>
              <span className="shrink-0 py-3 text-mute">{timeAgo(notification.createdAt)}</span>
            </li>
          );
        })}
      </ul>
      {notifications.length === 0 && (
        <>
          <p>Nothing yet. You will see it here when people like, comment, follow you, or do something you did.</p>
          <ShareButton path={`/u/${me.username}`} title={`${me.displayName || me.username} on Stacks`}>
            Share your profile
          </ShareButton>
        </>
      )}
    </div>
  );
}
