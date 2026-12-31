import { getDb } from './db';
import type { Prisma } from './generated/prisma';
import type { ReportKind, ReportReason } from './reasons';

type Db = Prisma.TransactionClient;

/**
 * Everyone `viewer` may see: not suspended, and no block either way. Every query that shows people, or something
 * they made, has to go through this. Totals ("12 people went skydiving") still count people who blocked each other.
 */
export const visibleTo = (viewer: string) =>
  ({ suspendedAt: null, blocks: { none: { blockedId: viewer } }, blockedBy: { none: { blockerId: viewer } } }) satisfies Prisma.ProfileWhereInput;

/** The ones among `people` who and `viewer` can see each other. */
export async function visibleAmong(db: Db, viewer: string, people: string[]): Promise<string[]> {
  if (people.length === 0) return [];
  return (await db.profile.findMany({ where: { id: { in: people }, ...visibleTo(viewer) }, select: { id: true } })).map(({ id }) => id);
}

const personSelect = { id: true, username: true, displayName: true, avatarUrl: true } satisfies Prisma.ProfileSelect;
export type ShownPerson = Prisma.ProfileGetPayload<{ select: typeof personSelect }>;

/** Newest first. */
export async function blockedBy(userId: string): Promise<ShownPerson[]> {
  const blocks = await getDb().block.findMany({ where: { blockerId: userId }, orderBy: { createdAt: 'desc' }, select: { blocked: { select: personSelect } } });
  return blocks.map(({ blocked }) => blocked);
}

export async function suspendedPeople(): Promise<ShownPerson[]> {
  return getDb().profile.findMany({ where: { suspendedAt: { not: null } }, orderBy: { suspendedAt: 'desc' }, select: personSelect });
}

/** Everything people reported about one post, comment or person. */
export type Case = {
  kind: ReportKind;
  targetId: string;
  person: ShownPerson & { suspendedAt: Date | null };
  /** What it said when it was first reported. */
  quote: string;
  photos: string[];
  /** Deleted since, by whoever made it. */
  isGone: boolean;
  reports: { id: string; reason: ReportReason; note: string | null; createdAt: Date; reporter: { username: string } }[];
};

/** What still has to be looked at, the most recently reported first. */
export async function openCases(): Promise<Case[]> {
  const reports = await getDb().report.findMany({
    where: { resolvedAt: null },
    orderBy: { createdAt: 'desc' },
    take: 300,
    select: {
      id: true, kind: true, targetId: true, quote: true, reason: true, note: true, createdAt: true,
      reporter: { select: { username: true } },
      person: { select: { ...personSelect, bannerUrl: true, suspendedAt: true } },
    },
  });
  const ids = (kind: ReportKind) => reports.filter((report) => report.kind === kind).map(({ targetId }) => targetId);
  const [posts, comments] = await Promise.all([
    getDb().experience.findMany({ where: { id: { in: ids('POST') } }, select: { id: true, photos: { select: { url: true }, orderBy: { position: 'asc' } } } }),
    getDb().comment.findMany({ where: { id: { in: ids('COMMENT') } }, select: { id: true } }),
  ]);

  const cases = new Map<string, Case>();
  for (const { kind, targetId, quote, person: { bannerUrl, ...person }, ...report } of reports) {
    const known = cases.get(`${kind} ${targetId}`);
    if (known) {
      known.reports.push(report);
      known.quote = quote;
      continue;
    }
    const post = posts.find(({ id }) => id === targetId);
    cases.set(`${kind} ${targetId}`, {
      kind, targetId, person, quote,
      photos: kind === 'PERSON' ? [person.avatarUrl, bannerUrl].filter((url) => url !== null) : (post?.photos.map(({ url }) => url) ?? []),
      isGone: kind === 'POST' ? !post : kind === 'COMMENT' && !comments.some(({ id }) => id === targetId),
      reports: [report],
    });
  }
  return [...cases.values()];
}

/** How many posts, comments and people are waiting. With `since`, only what was reported after that. */
export async function countCases(since?: Date): Promise<number> {
  return (await getDb().report.groupBy({ by: ['kind', 'targetId'], where: { resolvedAt: null, ...(since && { createdAt: { gt: since } }) } })).length;
}
