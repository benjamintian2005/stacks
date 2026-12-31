import { getDb } from './db';
import type { NotificationType, Prisma } from './generated/prisma';
import { later } from './later';
import { mentionedIn } from './mentions';
import { sendTo, type PushMessage } from './push';
import { countCases, visibleAmong, visibleTo } from './safety';
import { isActivity, nameOf, sentence } from './suggest/verbs';
import { withUsernames } from './usernames';

type Db = Prisma.TransactionClient;
type About = { type: NotificationType; actorId: string; experienceId?: string; commentId?: string };

/** Tells each of these people once, in Activity and on their phones. Never the person who did it, or anyone who can't see them. */
export async function notify(db: Db, about: About, people: string[]): Promise<void> {
  const others = [...new Set(people)].filter((userId) => userId !== about.actorId);
  const data = (await visibleAmong(db, about.actorId, others)).map((userId) => ({ ...about, userId }));
  if (data.length === 0) return;
  const ids = (await db.notification.createManyAndReturn({ data, select: { id: true } })).map(({ id }) => id);
  // By then it is saved. If something went wrong after this, or it was taken back already, they aren't there any more.
  later('Notifying phones', () => tellPhones(ids));
}

type Undoable = { type: 'LIKED'; actorId: string; experienceId: string } | { type: 'FOLLOWED'; actorId: string; userId: string };

/** Takes back the news about a like or follow. */
export async function undo(db: Db, about: Undoable): Promise<void> {
  await db.notification.updateMany({ where: about, data: { undone: true } });
}

/** Like `notify`, but the second time around it only puts back what was there: nobody's phone buzzes twice for one like. */
export async function notifyOnce(db: Db, about: Undoable, person: string): Promise<void> {
  const { count } = await db.notification.updateMany({ where: about, data: { undone: false } });
  if (count === 0) await notify(db, { type: about.type, actorId: about.actorId, ...(about.type === 'LIKED' && { experienceId: about.experienceId }) }, [person]);
}

/** The ids of everyone a text mentions who exists. `before` is the text it replaces: those people already know. */
export async function mentionedPeople(db: Db, text: string | null, before: string | null = null): Promise<string[]> {
  const known = mentionedIn(before);
  const names = mentionedIn(text).filter((name) => !known.includes(name)).slice(0, 20);
  return (await withUsernames(db, names)).map(({ id }) => id);
}

/** Up to this many people who did the same thing all hear about the next one. After that only followers do. */
const FEW = 20;

/** Who wants to know that `actorId` did this: the others who did, as long as it stays special. */
export async function whoDidItToo(db: Db, key: string, actorId: string): Promise<string[]> {
  const before = await db.experience.findMany({ where: { catalogKey: key }, distinct: ['userId'], select: { userId: true }, take: 1000 });
  // Going again is no news.
  if (before.some(({ userId }) => userId === actorId)) return [];
  const others = before.map(({ userId }) => userId);
  if (others.length <= FEW) return others;
  const followers = await db.follow.findMany({ where: { followingId: actorId, followerId: { in: others } }, select: { followerId: true } });
  return followers.map(({ followerId }) => followerId);
}

/** Left out when it is by, or on a post of, somebody you don't see any more. */
const shownTo = (userId: string) =>
  ({ userId, undone: false, actor: visibleTo(userId), OR: [{ experienceId: null }, { experience: { user: visibleTo(userId) } }] }) satisfies Prisma.NotificationWhereInput;

/** For moderators that includes what was reported. */
export async function countNew(userId: string): Promise<number> {
  const profile = await getDb().profile.findUnique({ where: { id: userId }, select: { activitySeenAt: true, isModerator: true } });
  if (!profile) return 0;
  const since = profile.activitySeenAt;
  const [news, cases] = await Promise.all([getDb().notification.count({ where: { ...shownTo(userId), createdAt: { gt: since } } }), profile.isModerator ? countCases(since) : 0]);
  return news + cases;
}

const notificationSelect = (userId: string) =>
  ({
    id: true,
    type: true,
    createdAt: true,
    actor: { select: { id: true, username: true, displayName: true, avatarUrl: true, followers: { where: { followerId: userId }, select: { followerId: true } } } },
    experience: { select: { id: true, title: true, verb: true, category: true, catalogKey: true, location: true, description: true } },
    comment: { select: { text: true } },
  }) satisfies Prisma.NotificationSelect;

export type NotificationData = Prisma.NotificationGetPayload<{ select: ReturnType<typeof notificationSelect> }>;

export async function notificationsOf(userId: string, take = 60): Promise<NotificationData[]> {
  return getDb().notification.findMany({ where: shownTo(userId), select: notificationSelect(userId), orderBy: { createdAt: 'desc' }, take });
}

/** What happened, as the rest of a sentence that starts with a name. */
export function storyOf({ type, experience }: NotificationData): string {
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

/** The words it is about: the comment, or the note that mentions you. */
export const quoteOf = ({ type, experience, comment }: NotificationData) => comment?.text ?? (type === 'MENTIONED' ? experience?.description : null) ?? null;

export const urlOf = ({ actor, experience, comment }: NotificationData) => (experience ? `/experience/${experience.id}${comment ? '#comments' : ''}` : `/u/${actor.username}`);

const asMessage = (notification: NotificationData): PushMessage => ({
  title: `${notification.actor.displayName || notification.actor.username} ${storyOf(notification)}`,
  body: quoteOf(notification) ?? '',
  url: urlOf(notification),
  // Ten likes on one post are one line on a phone. Comments all stay.
  tag: notification.type === 'LIKED' ? `liked ${notification.experience?.id}` : notification.id,
});

async function tellPhones(ids: string[]): Promise<void> {
  const rows = await getDb().notification.findMany({ where: { id: { in: ids }, user: { phones: { some: {} } } }, select: { id: true, userId: true } });
  await Promise.all(
    rows.map(async ({ id, userId }) => {
      const [notification, news] = await Promise.all([
        getDb().notification.findFirst({ where: { ...shownTo(userId), id }, select: notificationSelect(userId) }),
        countNew(userId),
      ]);
      if (notification) await sendTo(userId, { ...asMessage(notification), news });
    }),
  );
}

/** Something was reported that nobody reported before. */
export async function tellModerators(about: string, reporterId: string): Promise<void> {
  const moderators = await getDb().profile.findMany({ where: { isModerator: true, id: { not: reporterId }, phones: { some: {} } }, select: { id: true } });
  await Promise.all(moderators.map(async ({ id }) => sendTo(id, { title: 'New report', body: about, url: '/reports', tag: 'reports', news: await countNew(id) })));
}
