import type { Prisma } from './generated/prisma';

/**
 * Who has these usernames, whatever the capitals. In plain SQL, because Prisma's insensitive
 * comparison is a pattern in which "_" stands for any letter: "sam_x" would also find "samax".
 */
export async function withUsernames(db: Pick<Prisma.TransactionClient, '$queryRaw'>, names: string[]): Promise<{ id: string; username: string }[]> {
  if (names.length === 0) return [];
  const wanted = names.map((name) => name.toLowerCase());
  return db.$queryRaw<{ id: string; username: string }[]>`SELECT "id", "username" FROM "Profile" WHERE lower("username") = ANY(${wanted}::text[])`;
}
