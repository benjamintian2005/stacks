import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import EditPostForm from '@/components/EditPostForm';
import { requireUserId } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { nameOf } from '@/lib/suggest/verbs';

export const metadata: Metadata = { title: 'Edit post' };

export default async function EditPostPage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();
  const post = await getDb().experience.findFirst({
    where: { id: experienceId, userId },
    select: { title: true, catalogKey: true, description: true, location: true, experiencedAt: true },
  });
  if (!post) notFound();

  return (
    <div className="page">
      <h1 className="title mb-6 text-4xl">{nameOf(post.catalogKey, post.title)}</h1>
      <EditPostForm
        experienceId={experienceId}
        initial={{ description: post.description ?? '', location: post.location ?? '', experiencedAt: post.experiencedAt.toISOString().slice(0, 10) }}
      />
    </div>
  );
}
