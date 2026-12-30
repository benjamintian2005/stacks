import Image from 'next/image';
import { BookOpen, Clapperboard, Gamepad2, MapPin, Mountain, Music, Sparkles, Trophy, Utensils, type LucideIcon } from 'lucide-react';
import { CATEGORY_COLOR, type Category } from '@/lib/categories';

const ICON: Record<Category, LucideIcon> = {
  SPORTS: Trophy, MUSIC: Music, STAGE: Clapperboard, OUTDOORS: Mountain, PLACES: MapPin, FOOD: Utensils, GAMES: Gamepad2, BOOKS: BookOpen, OTHER: Sparkles,
};

/** A picture of the thing. Without one, its kind's colour and icon, so lists still line up. */
export default function Picture({ category, url, size = 'h-14 w-11' }: { category: Category; url: string | null; size?: string }) {
  const Icon = ICON[category];
  return (
    <span aria-hidden className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-md text-slab ${CATEGORY_COLOR[category]} ${size}`}>
      {url ? <Image src={url} alt="" fill sizes="160px" className="object-cover" unoptimized={url.includes('wikimedia.org')} /> : <Icon className="h-1/2 max-h-12 w-1/2" />}
    </span>
  );
}
