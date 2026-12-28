import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CommentForm from '@/components/CommentForm';
import DeleteExperienceButton from '@/components/DeleteExperienceButton';
import LikeButton from '@/components/LikeButton';
import RateExperience from '@/components/RateExperience';
import { requireUserId } from '@/lib/auth';
import { CATEGORY_COLOR, CATEGORY_LABEL } from '@/lib/categories';
import { formatDay } from '@/lib/dates';
import { getDb } from '@/lib/db';

export const metadata: Metadata = { title: 'Experience' };

export default async function ExperiencePage({ params }: { params: Promise<{ experienceId: string }> }) {
  const { experienceId } = await params;
  const userId = await requireUserId();

  const experience = await getDb().experience.findUnique({
    where: { id: experienceId },
    include: {
      user: true,
      photos: { orderBy: { position: 'asc' } },
      likes: { where: { userId } },
      _count: { select: { likes: true, wins: true, losses: true } },
      comments: { include: { user: true }, orderBy: { createdAt: 'asc' } },
    },
  });
  if (!experience) notFound();

  const { rankOrder, user, _count: counts } = experience;
  const [ahead, ranked] =
    rankOrder === null
      ? [0, 0]
      : await Promise.all([
          getDb().experience.count({ where: { userId: user.id, rankOrder: { lt: rankOrder } } }),
          getDb().experience.count({ where: { userId: user.id, rankOrder: { not: null } } }),
        ]);
  const isMine = user.id === userId;

  return (
    <div className="page">
      <div className={`rounded-lg p-4 text-slab ${CATEGORY_COLOR[experience.category]}`}>
        <p className="text-sm font-bold">{CATEGORY_LABEL[experience.category]}</p>
        <h1 className="title mt-10 text-5xl">{experience.title}</h1>
        <p className="mt-2 font-medium">{[formatDay(experience.experiencedAt), experience.location].filter(Boolean).join(', ')}</p>
      </div>

      {experience.rating !== null && (
        <dl className="mt-4 grid grid-cols-3 gap-3">
          {[
            ['Rating', `${experience.rating}/10`],
            ['Rank', rankOrder === null ? '-' : `#${ahead + 1} of ${ranked}`],
            ['Matchups', `${counts.wins} won, ${counts.losses} lost`],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-mute">{label}</dt>
              <dd className="title text-2xl tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {isMine && <RateExperience key={experience.rating} experienceId={experience.id} rating={experience.rating} />}

      {experience.description && <p className="mt-6 whitespace-pre-wrap text-lg">{experience.description}</p>}

      {experience.photos.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-0.5 overflow-hidden rounded-lg">
          {experience.photos.map((photo, i) => (
            <div key={photo.id} className="relative aspect-square bg-line">
              <Image
                src={photo.url}
                alt={`Photo ${i + 1} of ${experience.photos.length}, ${experience.title}`}
                fill
                sizes="(min-width: 640px) 310px, 50vw"
                className="object-cover"
              />
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between border-t border-line pt-3">
        <Link href={`/u/${user.username}`} className="flex min-h-11 items-center font-bold">
          @{user.username}
        </Link>
        <LikeButton experienceId={experience.id} initialCount={counts.likes} initialLiked={experience.likes.length > 0} />
      </div>
      {experience.comments.map((comment) => (
        <p key={comment.id} className="mt-2">
          <Link href={`/u/${comment.user.username}`} className="font-bold">
            @{comment.user.username}
          </Link>{' '}
          {comment.text}
        </p>
      ))}
      <CommentForm experienceId={experience.id} />

      {isMine && <DeleteExperienceButton experienceId={experience.id} />}
    </div>
  );
}
