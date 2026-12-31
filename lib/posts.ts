import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import { realMentions } from './people';
import { visibleTo } from './safety';
import { averages } from './things';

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
    user: { select: { id: true, username: true, displayName: true } },
    // The latest few, for the back of the photo.
    comments: { where: { user: visibleTo(userId) }, select: { id: true, text: true, user: { select: { username: true, displayName: true } } }, orderBy: { createdAt: 'desc' }, take: 2 },
    likes: { where: { userId }, select: { userId: true } },
    _count: { select: { likes: { where: { user: visibleTo(userId) } }, comments: { where: { user: visibleTo(userId) } } } },
  }) satisfies Prisma.ExperienceSelect;

export type PostData = Prisma.ExperienceGetPayload<{ select: ReturnType<typeof postSelect> }> & {
  isMine: boolean;
  /** How many other people did the same thing. */
  others: number;
  /** Whether you are one of those others. */
  youToo: boolean;
  /** People mentioned in the notes and comments who exist, in lower case. */
  mentions: string[];
};

/** Posts for a feed, newest first, as `userId` sees them: without anybody they blocked, or who blocked them. */
export async function findPosts(userId: string, where: Prisma.ExperienceWhereInput, take = 50): Promise<PostData[]> {
  const posts = await getDb().experience.findMany({ where: { AND: [where, { user: visibleTo(userId) }] }, select: postSelect(userId), orderBy: { createdAt: 'desc' }, take });
  const keys = [...new Set(posts.flatMap((post) => post.catalogKey ?? []))];
  const [counts, yours, mentions] = await Promise.all([
    averages(keys),
    getDb().experience.findMany({ where: { userId, catalogKey: { in: keys } }, distinct: ['catalogKey'], select: { catalogKey: true } }),
    realMentions(posts.flatMap((post) => [post.description, ...post.comments.map((comment) => comment.text)])),
  ]);
  const didIt = new Set(yours.map(({ catalogKey }) => catalogKey));
  return posts.map((post) => ({
    ...post,
    isMine: post.user.id === userId,
    others: Math.max(0, (counts.get(post.catalogKey ?? '')?.people ?? 1) - 1),
    youToo: post.user.id !== userId && didIt.has(post.catalogKey),
    mentions,
  }));
}
