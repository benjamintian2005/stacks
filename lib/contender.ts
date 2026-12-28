import type { Contender } from '@/components/Duel';
import { formatDay } from './dates';
import type { Slab } from './stack';

export function toContender(slab: Slab): Contender {
  return {
    id: slab.id,
    title: slab.title,
    category: slab.category,
    detail: [formatDay(slab.experiencedAt), slab.location].filter(Boolean).join(', '),
    photoUrl: slab.photos[0]?.url ?? null,
  };
}
