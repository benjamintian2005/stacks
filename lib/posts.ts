import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { picturesFor } from './things';

const postSelect = (userId: string) =>
  ({
    id: true,
    title: true,
    category: true,
    catalogKey: true,
    reaction: true,
    score: true,
    description: true,
    location: true,
    experiencedAt: true,
    createdAt: true,
    photos: { select: { id: true, url: true }, orderBy: { position: 'asc' } },
    user: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
    likes: { where: { userId }, select: { userId: true } },
    _count: { select: { likes: true, comments: true } },
  }) satisfies Prisma.ExperienceSelect;

export type PostData = Prisma.ExperienceGetPayload<{ select: ReturnType<typeof postSelect> }> & { pictureUrl: string | null };

/** Posts for a feed, newest first, as `userId` sees them. */
export async function findPosts(userId: string, where: Prisma.ExperienceWhereInput, take = 50): Promise<PostData[]> {
  const posts = await getDb().experience.findMany({ where, select: postSelect(userId), orderBy: { createdAt: 'desc' }, take });
  const pictures = await picturesFor(posts.map((post) => post.catalogKey));
  return posts.map((post) => ({ ...post, pictureUrl: pictures.get(post.catalogKey ?? '') ?? null }));
}
