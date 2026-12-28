'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search } from 'lucide-react';

const DELAY_MS = 250;

/** Keeps the address in step with what is typed; the page does the searching. */
export default function SearchBox({ initial }: { initial: string }) {
  const [text, setText] = useState(initial);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (text.trim() === initial.trim()) return;
    const timer = setTimeout(() => {
      const query = text.trim();
      router.replace(query ? `${pathname}?q=${encodeURIComponent(query)}` : pathname, { scroll: false });
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, initial, pathname, router]);

  return (
    <div role="search" className="relative">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" aria-hidden />
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={120}
        autoComplete="off"
        autoCapitalize="none"
        enterKeyHint="search"
        aria-label="Search people and things"
        placeholder="People, games, concerts, movies…"
        className="field min-h-14 pl-12 text-lg font-semibold"
      />
    </div>
  );
}
