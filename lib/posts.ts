import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { averages, picturesFor } from './things';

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
    _count: { select: { likes: true, comments: true } },
  }) satisfies Prisma.ExperienceSelect;

export type PostData = Prisma.ExperienceGetPayload<{ select: ReturnType<typeof postSelect> }> & {
  pictureUrl: string | null;
  /** How many other people did the same thing. */
  others: number;
};

/** Posts for a feed, newest first, as `userId` sees them. */
export async function findPosts(userId: string, where: Prisma.ExperienceWhereInput, take = 50): Promise<PostData[]> {
  const posts = await getDb().experience.findMany({ where, select: postSelect(userId), orderBy: { createdAt: 'desc' }, take });
  const keys = [...new Set(posts.flatMap((post) => post.catalogKey ?? []))];
  const [pictures, counts] = await Promise.all([picturesFor(keys), averages(keys)]);
  return posts.map((post) => ({
    ...post,
    pictureUrl: pictures.get(post.catalogKey ?? '') ?? null,
    others: Math.max(0, (counts.get(post.catalogKey ?? '')?.people ?? 1) - 1),
  }));
}
