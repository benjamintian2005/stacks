import Link from 'next/link';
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
  ].filter(Boolean);
  return (
    <li className="border-b border-line pb-1">
      <Link href={thingHref(key)} className="block min-h-11 pb-1 pt-3 [overflow-wrap:anywhere]">
        {name}
        <span className="block text-mute empty:hidden">{facts.join(', ') || detail}</span>
      </Link>
      <div className="flex gap-x-5.5">
        {isMe && (
          <Link href={logHref({ key, title, detail, verb, category, location })} className="link">
            Did it<span className="sr-only">: {name}</span>
          </Link>
        )}
        {want.mine !== null && (
          <WantButton initial={want.mine} name={name} thing={{ key, title, detail, verb, category, location: null }} add={isMe ? 'Put it back' : 'Want to do'} remove={isMe ? 'Remove' : 'On your list too'} />
        )}
        {!isMe && want.mine === null && <span className="flex min-h-11 items-center text-mute">You did this</span>}
      </div>
    </li>
  );
}
