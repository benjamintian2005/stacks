import type { Prisma } from './generated/prisma';
import { arrange, type Reaction } from './ranking';

type Tx = Prisma.TransactionClient;
export type Ranked = { id: string; reaction: Reaction };

/** What a row in someone's ranking needs. */
export const entrySelect = {
  id: true,
  title: true,
  verb: true,
  category: true,
  catalogKey: true,
  reaction: true,
  score: true,
  rankOrder: true,
  location: true,
  experiencedAt: true,
  photos: { select: { url: true }, orderBy: { position: 'asc' }, take: 1 },
} satisfies Prisma.ExperienceSelect;

export type Entry = Prisma.ExperienceGetPayload<{ select: typeof entrySelect }>;

export const bestFirst = [{ rankOrder: 'asc' }, { createdAt: 'desc' }] satisfies Prisma.ExperienceOrderByWithRelationInput[];

/** The user's ranked experiences, best first. Holds a lock so two quick answers can't overwrite each other. */
export async function lockStack(tx: Tx, userId: string): Promise<Ranked[]> {
  await tx.$queryRaw`SELECT id FROM "Profile" WHERE id = ${userId} FOR UPDATE`;
  const found = await tx.experience.findMany({
    where: { userId, reaction: { not: null } },
    orderBy: bestFirst,
    select: { id: true, reaction: true },
  });
  return found.map(({ id, reaction }) => ({ id, reaction: reaction! }));
}

/** Saves a stack in this order. One new entry shifts everybody's score a little, so all are written. */
export async function saveStack(tx: Tx, userId: string, stack: Ranked[]): Promise<void> {
  const items = arrange(stack);
  await tx.$executeRaw`
    UPDATE "Experience" AS e
    SET "rankOrder" = v.place::int - 1, "score" = v.score
    FROM unnest(${items.map((item) => item.id)}::text[], ${items.map((item) => item.score)}::float8[]) WITH ORDINALITY AS v(id, score, place)
    WHERE e.id = v.id AND e."userId" = ${userId}`;
}

/** Deletes an experience and closes the gap in its owner's ranking. With `ownerId`, only if it is theirs. Null when there was nothing to delete. */
export async function removeExperience(tx: Tx, id: string, ownerId?: string): Promise<{ catalogKey: string | null; photos: string[] } | null> {
  const found = await tx.experience.findFirst({ where: { id, userId: ownerId }, select: { userId: true, catalogKey: true, photos: { select: { url: true } } } });
  if (!found) return null;
  const stack = await lockStack(tx, found.userId);
  await tx.experience.deleteMany({ where: { id } });
  await saveStack(tx, found.userId, stack.filter((item) => item.id !== id));
  return { catalogKey: found.catalogKey, photos: found.photos.map(({ url }) => url) };
}

/** Puts an item in the middle of the things with the same reaction, until matchups say better. */
export function insertInMiddle(stack: Ranked[], item: Ranked): Ranked[] {
  const rest = stack.filter((other) => other.id !== item.id);
  const group = rest.filter((other) => other.reaction === item.reaction);
  const next = group[Math.floor(group.length / 2)];
  const at = next ? rest.indexOf(next) : group.length > 0 ? rest.indexOf(group.at(-1)!) + 1 : rest.length;
  return [...rest.slice(0, at), item, ...rest.slice(at)];
}
