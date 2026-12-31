import Image from 'next/image';
import { formatDay } from '@/lib/dates';
import { isTallPhoto, stampOf } from '@/lib/photo';

/** The date in the corner. Whatever it is on says the same in words. */
export function Stamp({ date, small = false }: { date: Date; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`absolute flex gap-[0.62em] font-stamp leading-none tracking-[0.06em] text-[#ffb054] [text-shadow:0_0_1px_#a33a00,0_0_3px_rgb(190_60_0/0.9),0_0_7px_rgb(60_15_0/0.55)] ${
        small ? 'bottom-2 right-2.5 text-[0.5625rem]' : 'bottom-3.5 right-4 text-[0.9375rem]'
      }`}
    >
      {stampOf(date).map((part, i) => (
        <span key={i}>{part}</span>
      ))}
    </span>
  );
}

/** A photo. With a date it is somebody's own; pictures from elsewhere don't get one. */
export function Picture({
  url,
  alt,
  date,
  small = false,
  shape,
  preload = false,
}: {
  url: string;
  /** What it is a photo of. The date is added. Empty when what it is in says so. */
  alt: string;
  date?: Date;
  small?: boolean;
  /** Cuts an upright photo down, where two have to fit on one screen. */
  shape?: 'wide';
  /** For the first one on the page. */
  preload?: boolean;
}) {
  return (
    <span className={`relative block overflow-hidden bg-film ${isTallPhoto(url) && !shape ? 'aspect-[3/4]' : 'aspect-[4/3]'}`}>
      <Image
        src={url}
        alt={alt && date ? `${alt}, ${formatDay(date)}` : alt}
        fill
        preload={preload}
        sizes={small ? '200px' : '(min-width: 28rem) 25rem, 90vw'}
        className="object-cover"
        unoptimized={url.includes('wikimedia.org')}
      />
      {date && <Stamp date={date} small={small} />}
    </span>
  );
}

/** One piece of paper: a photo, and on the edge below it the words that belong to it. Without a photo just the words. */
export default function Print({ photo, children }: { photo?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="paper p-2.5">
      {photo}
      {children && <div className={`px-1.5 ${photo ? 'pb-1 pt-2.5' : 'py-1.5'}`}>{children}</div>}
    </div>
  );
}
