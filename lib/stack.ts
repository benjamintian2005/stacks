import type { Prisma } from './generated/prisma';

type Tx = Prisma.TransactionClient;

/** What a slab needs to draw itself. */
export const slabSelect = {
  id: true,
  title: true,
  category: true,
  rating: true,
  rankOrder: true,
  location: true,
  experiencedAt: true,
  photos: { select: { url: true }, orderBy: { position: 'asc' }, take: 1 },
} satisfies Prisma.ExperienceSelect;

export type Slab = Prisma.ExperienceGetPayload<{ select: typeof slabSelect }>;

export const bestFirst = [{ rankOrder: 'asc' }, { createdAt: 'desc' }] satisfies Prisma.ExperienceOrderByWithRelationInput[];

/** The user's ranked experiences, best first. Holds a lock so two quick answers can't overwrite each other. */
export async function lockStack(tx: Tx, userId: string): Promise<{ id: string; rating: number | null }[]> {
  await tx.$queryRaw`SELECT id FROM "Profile" WHERE id = ${userId} FOR UPDATE`;
  return tx.experience.findMany({
    where: { userId, rankOrder: { not: null } },
    orderBy: bestFirst,
    select: { id: true, rating: true },
  });
}

export async function saveOrder(tx: Tx, userId: string, ids: string[]): Promise<void> {
  await tx.$executeRaw`
    UPDATE "Experience" AS e
    SET "rankOrder" = v.place::int - 1
    FROM unnest(${ids}::text[]) WITH ORDINALITY AS v(id, place)
    WHERE e.id = v.id AND e."userId" = ${userId} AND e."rankOrder" IS DISTINCT FROM v.place::int - 1`;
}
