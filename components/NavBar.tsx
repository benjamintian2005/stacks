'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Plus, Search, User } from 'lucide-react';

export default function NavBar({ username }: { username: string }) {
  const pathname = usePathname();
  const items = [
    { href: '/', label: 'Home', icon: Home, active: pathname === '/' },
    { href: '/search', label: 'Search', icon: Search, active: pathname === '/search' || pathname.startsWith('/thing') },
    { href: '/log', label: 'Stack', icon: Plus, active: pathname === '/log' || pathname.startsWith('/rank') },
    { href: `/u/${username}`, label: 'You', icon: User, active: pathname === `/u/${username}` || pathname === '/settings' },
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
                <Icon className="h-6 w-6" strokeWidth={active ? 2.75 : 2} aria-hidden />
              )}
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
