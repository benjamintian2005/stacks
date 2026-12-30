import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import type { Contender } from '@/components/Duel';
import PlacementFlow from '@/components/PlacementFlow';
import { requireUserId } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { getDb } from '@/lib/db';
import { bestFirst, entrySelect } from '@/lib/stack';
import { picturesFor } from '@/lib/things';

export const metadata: Metadata = { title: 'Which did you like more?' };

export default async function RankPage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();

  const item = await getDb().experience.findFirst({ where: { id: experienceId, userId }, select: entrySelect });
  if (!item) notFound();
  if (item.reaction === null) redirect(`/experience/${experienceId}`);

  // Only against things you felt the same about: whether a film you hated beats one you loved isn't a question.
  const rivals = await getDb().experience.findMany({
    where: { userId, reaction: item.reaction, id: { not: experienceId } },
    select: entrySelect,
    orderBy: bestFirst,
  });
  if (rivals.length === 0) redirect(`/experience/${experienceId}`);

  const pictures = await picturesFor([item, ...rivals].map((entry) => entry.catalogKey));
  const toContender = (entry: typeof item): Contender => ({
    id: entry.id,
    title: entry.title,
    category: entry.category,
    detail: [formatDay(entry.experiencedAt), entry.location].filter(Boolean).join(' · '),
    photoUrl: entry.photos[0]?.url ?? pictures.get(entry.catalogKey ?? '') ?? null,
  });

  return (
    <div className="page">
      <PlacementFlow key={experienceId} item={toContender(item)} rivals={rivals.map(toContender)} />
    </div>
  );
}
