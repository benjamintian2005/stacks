import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PersonRow from '@/components/PersonRow';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { likersOf } from '@/lib/people';
import { visibleTo } from '@/lib/safety';

export const metadata: Metadata = { title: 'Likes' };

export default async function LikesPage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();
  const [post, people] = await Promise.all([getDb().experience.findFirst({ where: { id: experienceId, user: visibleTo(userId) }, select: { id: true } }), likersOf(experienceId, userId)]);
  if (!post) notFound();

  return (
    <div className="page">
      <h1 className="font-bold">Liked by</h1>
      <ul>
        {people.map((person) => (
          <PersonRow key={person.id} person={person} me={userId} />
        ))}
      </ul>
      {people.length === 0 && <p>Nobody yet.</p>}
    </div>
  );
}
