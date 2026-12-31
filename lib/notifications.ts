import { getDb } from './db';
import type { NotificationType, Prisma } from './generated/prisma';
import { mentionedIn } from './mentions';
import { countCases, visibleAmong, visibleTo } from './safety';
import { withUsernames } from './usernames';

type Db = Prisma.TransactionClient;
type About = { type: NotificationType; actorId: string; experienceId?: string; commentId?: string };

/** Tells each of these people once. Never the person who did it, or anyone who can't see them. */
export async function notify(db: Db, about: About, people: string[]): Promise<void> {
  const others = [...new Set(people)].filter((userId) => userId !== about.actorId);
  const data = (await visibleAmong(db, about.actorId, others)).map((userId) => ({ ...about, userId }));
  if (data.length > 0) await db.notification.createMany({ data });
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
  ({ userId, actor: visibleTo(userId), OR: [{ experienceId: null }, { experience: { user: visibleTo(userId) } }] }) satisfies Prisma.NotificationWhereInput;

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
