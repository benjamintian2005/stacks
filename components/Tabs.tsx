import Link from 'next/link';

export type Tab = { href: string; label: string; active: boolean };

export default function Tabs({ tabs, label }: { tabs: Tab[]; label: string }) {
  return (
    <nav aria-label={label} className="flex border-b border-line">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={tab.href}
          aria-current={tab.active ? 'page' : undefined}
          className={`flex min-h-12 flex-1 items-center justify-center text-center font-bold ${tab.active ? 'text-ink' : 'text-mute'}`}
        >
          <span className={`flex min-h-12 items-center border-b-4 ${tab.active ? 'border-ink' : 'border-transparent'}`}>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
