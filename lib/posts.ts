import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { realMentions } from './people';
import { visibleTo } from './safety';
import { averages, picturesFor } from './things';
import { wantsAmong } from './wants';

const postSelect = (userId: string) =>
  ({
    id: true,
    title: true,
    verb: true,
    category: true,
    catalogKey: true,
    reaction: true,
    score: true,
    description: true,
    location: true,
    experiencedAt: true,
    createdAt: true,
    photos: { select: { id: true, url: true }, orderBy: { position: 'asc' } },
    user: { select: { id: true, username: true, displayName: true, avatarUrl: true, followers: { where: { followerId: userId }, select: { followerId: true } } } },
    likes: { where: { userId }, select: { userId: true } },
    _count: { select: { likes: { where: { user: visibleTo(userId) } }, comments: { where: { user: visibleTo(userId) } } } },
  }) satisfies Prisma.ExperienceSelect;

export type PostData = Prisma.ExperienceGetPayload<{ select: ReturnType<typeof postSelect> }> & {
  pictureUrl: string | null;
  /** How many other people did the same thing. */
  others: number;
  /** Whether this is on your want to do list. Null when you did it yourself. */
  wanted: boolean | null;
  /** People mentioned in the note who exist, in lower case. */
  mentions: string[];
};

/** Posts for a feed, newest first, as `userId` sees them: without anybody they blocked, or who blocked them. */
export async function findPosts(userId: string, where: Prisma.ExperienceWhereInput, take = 50): Promise<PostData[]> {
  const posts = await getDb().experience.findMany({ where: { AND: [where, { user: visibleTo(userId) }] }, select: postSelect(userId), orderBy: { createdAt: 'desc' }, take });
  const keys = [...new Set(posts.flatMap((post) => post.catalogKey ?? []))];
  const [pictures, counts, wants, mentions] = await Promise.all([picturesFor(keys), averages(keys), wantsAmong(userId, keys), realMentions(posts.map((post) => post.description))]);
  return posts.map((post) => ({
    ...post,
    pictureUrl: pictures.get(post.catalogKey ?? '') ?? null,
    others: Math.max(0, (counts.get(post.catalogKey ?? '')?.people ?? 1) - 1),
    wanted: wants.get(post.catalogKey ?? '') ?? null,
    mentions,
  }));
}
