'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bell, Home, Plus, Search, User } from 'lucide-react';

export default function NavBar({ username, news }: { username: string; /** How many notifications are new. */ news: number }) {
  const pathname = usePathname();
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
  const items = [
    { href: '/', label: 'Home', icon: Home, active: pathname === '/' },
    { href: '/search', label: 'Search', icon: Search, active: pathname === '/search' || pathname.startsWith('/thing') },
    { href: '/log', label: 'Stack', icon: Plus, active: pathname === '/log' || pathname.startsWith('/rank') },
    { href: '/activity', label: 'Activity', icon: Bell, active: pathname === '/activity' },
    { href: mine, label: 'You', icon: User, active: pathname === mine || pathname.startsWith(`${mine}/`) || pathname === '/settings' },
  ];

  // Within thumb reach on a phone, along the top on anything wider.
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] sm:static sm:border-b sm:border-t-0"
    >
      <ul className="mx-auto flex max-w-[40rem] sm:px-4">
        {items.map(({ href, label, icon: Icon, active }) => (
          <li key={href} className="flex-1">
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-semibold sm:flex-row sm:gap-2 sm:text-sm ${
                active ? 'text-ink' : 'text-mute'
              }`}
            >
              {label === 'Stack' ? (
                <span className="flex h-6 w-10 items-center justify-center rounded-md bg-ink text-ground">
                  <Icon className="h-5 w-5" strokeWidth={3} aria-hidden />
                </span>
              ) : (
                <span className="relative">
                  <Icon className="h-6 w-6" strokeWidth={active ? 2.75 : 2} aria-hidden />
                  {label === 'Activity' && unseen > 0 && (
                    <span className="absolute -right-2.5 -top-1.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-liked px-1 text-[0.6875rem] font-extrabold leading-none text-slab ring-2 ring-ground">
                      <span aria-hidden>{unseen > 99 ? '99+' : unseen}</span>
                      <span className="sr-only">{unseen} new</span>
                    </span>
                  )}
                </span>
              )}
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
