import Link from 'next/link';

/** The one thing to do on this page, always within reach of a thumb. */
export default function BottomBar({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <>
      <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))]" />
      <Link href={href} className="paper fixed inset-x-0 bottom-0 z-30 pb-[env(safe-area-inset-bottom)] focus-visible:-outline-offset-4 focus-visible:outline-ink">
        <span className="mx-auto flex h-16 max-w-[28rem] items-center px-6">{children}</span>
      </Link>
    </>
  );
}
