import type { Metadata } from 'next';
import Link from 'next/link';
import VersusGame from '@/components/VersusGame';
import { requireUserId } from '@/lib/auth';
import { toContender } from '@/lib/contender';
import { getDb } from '@/lib/db';
import { nextPair, pairKey } from '@/lib/ranking';
import { bestFirst, slabSelect } from '@/lib/stack';

export const metadata: Metadata = { title: 'Versus' };

export default async function VersusPage() {
  const userId = await requireUserId();
  const [stack, matchups] = await Promise.all([
    getDb().experience.findMany({ where: { userId, rankOrder: { not: null } }, select: slabSelect, orderBy: bestFirst }),
    getDb().matchup.findMany({ where: { userId }, select: { winnerId: true, loserId: true } }),
  ]);

  if (stack.length < 2) {
    return (
      <div className="page">
        <h1 className="title text-4xl">It takes two</h1>
        <p className="mt-3 text-lg">Rate at least two experiences and you can pit them against each other here.</p>
        <Link href="/log" className="btn btn-main mt-6">
          Log something
        </Link>
      </div>
    );
  }

  const played = matchups.map((m) => pairKey(m.winnerId, m.loserId));
  // Picked here rather than in the browser, so the first pair doesn't change as the page loads.
  const firstPair = nextPair(stack.map((slab) => slab.id), new Set(played));

  return (
    <div className="page">
      <VersusGame contenders={stack.map(toContender)} played={played} firstPair={firstPair} />
    </div>
  );
}
