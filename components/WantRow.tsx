import Link from 'next/link';
import Picture from '@/components/Picture';
import WantButton from '@/components/WantButton';
import { logHref, thingHref } from '@/lib/suggest/link';
import type { Wanted } from '@/lib/wants';

/** One line of a want to do list. On your own, "Did it" logs it, which takes it off the list. */
export default function WantRow({ want, isMe }: { want: Wanted; isMe: boolean }) {
  const { key, name, title, detail, verb, category, location, people, others } = want;
  const facts = [
    location,
    people === 1 ? '1 person did this' : people > 1 && `${people} people did this`,
    others === 1 ? '1 other wants to' : others > 1 && `${others} others want to`,
    detail,
  ].filter(Boolean);
  return (
    <li className="flex min-h-18 items-center gap-1 border-b border-line py-2">
      <Link href={thingHref(key)} className="flex min-w-0 flex-1 items-center gap-3">
        <Picture category={category} url={want.imageUrl} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-extrabold leading-tight">{name}</span>
          <span className="line-clamp-2 text-sm leading-tight text-mute">{facts.join(' · ')}</span>
        </span>
      </Link>
      {isMe && (
        <Link href={logHref({ key, title, detail, verb, category, location })} aria-label={`Did it: ${name}`} className="btn btn-quiet min-h-11 shrink-0 px-3 text-sm">
          Did it
        </Link>
      )}
      {want.mine !== null && <WantButton small initial={want.mine} name={name} thing={{ key, title, detail, verb, category, location: null }} />}
      {!isMe && want.mine === null && <span className="shrink-0 text-sm text-mute">You did this</span>}
    </li>
  );
}
