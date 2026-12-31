import type { Metadata } from 'next';
import Link from 'next/link';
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
      <h1 className="title mb-2 text-4xl">Liked by</h1>
      <ul>
        {people.map((person) => (
          <PersonRow key={person.id} person={person} me={userId} />
        ))}
      </ul>
      {people.length === 0 && <p className="text-lg">Nobody yet.</p>}
      <Link href={`/experience/${experienceId}`} className="mt-2 inline-flex min-h-12 items-center font-bold underline underline-offset-4">
        Back to the post
      </Link>
    </div>
  );
}
