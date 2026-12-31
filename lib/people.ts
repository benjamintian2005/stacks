import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { mentionedIn } from './mentions';
import { visibleTo } from './safety';
import { withUsernames } from './usernames';

export async function followedBy(userId: string): Promise<string[]> {
  const rows = await getDb().follow.findMany({ where: { followerId: userId }, select: { followingId: true } });
  return rows.map((row) => row.followingId);
}

/** About 50 miles, in degrees of latitude. */
const NEARBY = 0.72;

/** People whose chosen city is within about 50 miles of this one. Nobody shows up without having picked a city. */
export function livesNear(area: { areaLat: number | null; areaLng: number | null }): Prisma.ProfileWhereInput | null {
  if (area.areaLat === null || area.areaLng === null) return null;
  // Degrees of longitude get narrower towards the poles.
  const across = NEARBY / Math.max(0.1, Math.cos((area.areaLat * Math.PI) / 180));
  return {
    areaLat: { gte: area.areaLat - NEARBY, lte: area.areaLat + NEARBY },
    areaLng: { gte: area.areaLng - across, lte: area.areaLng + across },
  };
}

export async function peopleNear(area: { areaLat: number | null; areaLng: number | null }): Promise<string[] | null> {
  const where = livesNear(area);
  if (!where) return null;
  return (await getDb().profile.findMany({ where, select: { id: true } })).map((person) => person.id);
}

/** Someone's profile by username, however it is capitalised. Null too when they are suspended or blocked `viewer`. */
export async function findProfile(username: string, viewer: string) {
  const [found] = await withUsernames(getDb(), [username]);
  if (!found) return null;
  const { suspendedAt, blocks } = visibleTo(viewer);
  const profile = await getDb().profile.findFirst({ where: { id: found.id, suspendedAt, blocks }, include: { blockedBy: { where: { blockerId: viewer }, select: { blockerId: true } } } });
  if (!profile) return null;
  const { blockedBy, ...rest } = profile;
  /** `isBlocked`: by the viewer, who can still get here to undo it. */
  return { ...rest, isBlocked: blockedBy.length > 0 };
}

export type Person = { id: string; username: string; displayName: string | null; avatarUrl: string | null; bio: string | null; logged: number; isFollowed: boolean; followsYou: boolean };

const personSelect = (viewer: string) =>
  ({
    id: true,
    username: true,
    displayName: true,
    avatarUrl: true,
    bio: true,
    _count: { select: { experiences: true } },
    followers: { where: { followerId: viewer }, select: { followerId: true } },
    following: { where: { followingId: viewer }, select: { followingId: true } },
  }) satisfies Prisma.ProfileSelect;

/** Lists of people `viewer` can see, with how they are connected. */
export async function findPeople(viewer: string, query: Omit<Prisma.ProfileFindManyArgs, 'select' | 'include' | 'omit'>): Promise<Person[]> {
  const people = await getDb().profile.findMany({ ...query, where: { AND: [query.where ?? {}, visibleTo(viewer)] }, select: personSelect(viewer) });
  return people.map(({ _count, followers, following, ...person }) => ({ ...person, logged: _count.experiences, isFollowed: followers.length > 0, followsYou: following.length > 0 }));
}

const MOST_LISTED = 200;

async function inOrder(viewer: string, ids: string[]): Promise<Person[]> {
  const people = await findPeople(viewer, { where: { id: { in: ids } } });
  return ids.flatMap((id) => people.find((person) => person.id === id) ?? []);
}

/** Newest first. */
export async function followersOf(profileId: string, viewer: string): Promise<Person[]> {
  const rows = await getDb().follow.findMany({ where: { followingId: profileId }, orderBy: { createdAt: 'desc' }, take: MOST_LISTED, select: { followerId: true } });
  return inOrder(viewer, rows.map((row) => row.followerId));
}

export async function followingOf(profileId: string, viewer: string): Promise<Person[]> {
  const rows = await getDb().follow.findMany({ where: { followerId: profileId }, orderBy: { createdAt: 'desc' }, take: MOST_LISTED, select: { followingId: true } });
  return inOrder(viewer, rows.map((row) => row.followingId));
}

export async function likersOf(experienceId: string, viewer: string): Promise<Person[]> {
  const rows = await getDb().like.findMany({ where: { experienceId }, orderBy: { createdAt: 'desc' }, take: MOST_LISTED, select: { userId: true } });
  return inOrder(viewer, rows.map((row) => row.userId));
}

/** Which of the people mentioned in these texts exist, in lower case. Only those become links. */
export async function realMentions(texts: (string | null)[]): Promise<string[]> {
  const names = [...new Set(texts.flatMap(mentionedIn))];
  return (await withUsernames(getDb(), names)).map(({ username }) => username.toLowerCase());
}
