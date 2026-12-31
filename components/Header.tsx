'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

/** The only menu there is: Stacks, Search, You. Pages you get to from those have "Back" instead. */
export default function Header({ username, news }: { username: string; /** How many notifications are new. */ news: number }) {
  const pathname = usePathname();
  const router = useRouter();
  const [count, setCount] = useState(news);

  // This menu stays while pages change, so it has to ask. Also when you come back to the app.
  useEffect(() => {
    const controller = new AbortController();
    const ask = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/activity', { signal: controller.signal });
        const { count } = response.ok ? ((await response.json()) as { count: number }) : { count: 0 };
        setCount(pathname === '/activity' ? 0 : count);
      } catch {
        // Next time, then.
      }
    };
    void ask();
    document.addEventListener('visibilitychange', ask);
    return () => {
      controller.abort();
      document.removeEventListener('visibilitychange', ask);
    };
  }, [pathname]);

  const unseen = pathname === '/activity' ? 0 : count;
  // The number on the app's icon. Phones only show it when notifications are on.
  useEffect(() => {
    navigator.setAppBadge?.(unseen).catch(() => {});
  }, [unseen]);

  const mine = `/u/${username}`;
  const isMain = pathname === '/' || pathname === '/search' || pathname === '/activity' || pathname === mine;

  const back = () => {
    // Opened from a notification or a link, there is nothing to go back to.
    if (window.history.length > 1) router.back();
    else router.push('/');
  };

  return (
    <header className="px-6 pt-1">
      <nav aria-label="Main" className="flex h-12 items-center gap-5.5">
        {isMain ? (
          <>
            <Link href="/" aria-current={pathname === '/' ? 'page' : undefined} className="mr-auto flex min-h-11 items-center font-bold">
              Stacks
            </Link>
            <Link href="/search" aria-current={pathname === '/search' ? 'page' : undefined} className="link aria-[current]:no-underline">
              Search
            </Link>
            <Link href={mine} aria-current={pathname === mine ? 'page' : undefined} className="link aria-[current]:no-underline">
              You{unseen > 0 && <span className="whitespace-pre"> ({unseen > 99 ? '99+' : unseen}<span className="sr-only"> new</span>)</span>}
            </Link>
          </>
        ) : (
          <button type="button" onClick={back} className="link">
            Back
          </button>
        )}
      </nav>
    </header>
  );
}
