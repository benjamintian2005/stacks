import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import PlacementFlow from '@/components/PlacementFlow';
import { requireUserId } from '@/lib/auth';
import { toContender } from '@/lib/contender';
import { getDb } from '@/lib/db';
import { bestFirst, slabSelect } from '@/lib/stack';

export const metadata: Metadata = { title: 'Which was better?' };

export default async function RankPage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();

  const stack = await getDb().experience.findMany({
    where: { userId, rankOrder: { not: null } },
    select: slabSelect,
    orderBy: bestFirst,
  });
  const slot = stack.findIndex((slab) => slab.id === experienceId);
  if (slot === -1) notFound();
  if (stack.length === 1) redirect(`/experience/${experienceId}`);

  return (
    <div className="page">
      <PlacementFlow
        key={experienceId}
        item={toContender(stack[slot])}
        others={stack.filter((slab) => slab.id !== experienceId).map(toContender)}
        slot={slot}
      />
    </div>
  );
}
