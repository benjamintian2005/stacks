import { getDb } from './db';
import type { Prisma } from './generated/prisma';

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
