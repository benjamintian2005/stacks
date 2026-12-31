'use client';

import { useRouter } from 'next/navigation';

/** "15 things", which on a tap can become "4 sports". */
export default function KindSelect({ base, value, kinds }: { base: string; value: string; /** The first one is everything. */ kinds: { value: string; label: string }[] }) {
  const router = useRouter();
  return (
    <select
      aria-label="What to show"
      value={value}
      onChange={(e) => router.replace(e.target.value ? `${base}?kind=${e.target.value}` : base, { scroll: false })}
      className="link min-w-0 cursor-pointer appearance-none bg-transparent [field-sizing:content]"
    >
      {kinds.map((kind) => (
        <option key={kind.value} value={kind.value} className="bg-ground text-ink">
          {kind.label}
        </option>
      ))}
    </select>
  );
}
