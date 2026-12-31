import Link from 'next/link';

/** One line of a list: "Skydiving ........ 9.6", like the songs on the back of a record. */
export default function Line({ href, number, title, detail, right }: { href: string; number?: number; title: string; detail?: string; right?: React.ReactNode }) {
  return (
    <Link href={href} className="block min-h-11 py-2.5">
      <span className="flex items-baseline gap-2">
        {number !== undefined && <span className={`shrink-0 tabular-nums ${number > 99 ? 'w-8' : 'w-5'}`}>{number}</span>}
        <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
        {right && (
          <>
            <span aria-hidden className="min-w-3 flex-1 border-b-2 border-dotted border-line" />
            <span className="shrink-0 tabular-nums">{right}</span>
          </>
        )}
      </span>
      {detail && <span className="line-clamp-2 text-mute">{detail}</span>}
    </Link>
  );
}
