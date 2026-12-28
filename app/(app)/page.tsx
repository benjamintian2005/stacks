import type { ReactNode } from 'react';
import Link from 'next/link';
import StackList from '@/components/StackList';
import { requireUserId } from '@/lib/auth';
import { CATEGORIES, CATEGORY_LABEL, isCategory, type Category } from '@/lib/categories';
import { getDb } from '@/lib/db';
import { bestFirst, slabSelect } from '@/lib/stack';

type Search = { view?: string; kind?: string };

export default async function HomePage({ searchParams }: { searchParams: Promise<Search> }) {
  const userId = await requireUserId();
  const { view, kind } = await searchParams;
  const byDate = view === 'date';
  const category = isCategory(kind) ? kind : null;

  const all = await getDb().experience.findMany({ where: { userId }, select: slabSelect, orderBy: bestFirst });

  if (all.length === 0) {
    return (
      <div className="page">
        <h1 className="title text-5xl">What&apos;s the best thing you&apos;ve ever done?</h1>
        <p className="mt-4 text-lg">
          Log a few things you&apos;ve been to, seen or eaten. Rate them, pit them against each other, and find out.
        </p>
        <Link href="/log" className="btn btn-main mt-6">
          Log the first one
        </Link>
      </div>
    );
  }

  const shown = category ? all.filter((slab) => slab.category === category) : all;
  const ranked = shown.filter((slab) => slab.rankOrder !== null);
  const unranked = shown.filter((slab) => slab.rankOrder === null);
  const places = new Map(ranked.map((slab, i) => [slab.id, i + 1]));
  const kinds = CATEGORIES.filter((c) => all.some((slab) => slab.category === c));

  const link = (next: { view?: 'date'; kind?: Category }) => {
    const query = new URLSearchParams(next);
    return query.size > 0 ? `/?${query}` : '/';
  };
  const keepView = byDate ? ({ view: 'date' } as const) : {};
  const keepKind = category ? { kind: category } : {};

  return (
    <div className="page">
      <div className="flex items-center justify-between gap-3">
        <h1 className="title text-4xl">Your stack</h1>
        <div className="flex gap-1 text-sm">
          <Chip href={link(keepKind)} active={!byDate}>
            Best
          </Chip>
          <Chip href={link({ ...keepKind, view: 'date' })} active={byDate}>
            Latest
          </Chip>
        </div>
      </div>

      {kinds.length > 1 && (
        <nav aria-label="Filter by kind" className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 py-1 text-sm">
          <Chip href={link(keepView)} active={!category}>
            Everything
          </Chip>
          {kinds.map((c) => (
            <Chip key={c} href={link({ ...keepView, kind: c })} active={category === c}>
              {c === 'OTHER' ? 'Other' : CATEGORY_LABEL[c]}
            </Chip>
          ))}
        </nav>
      )}

      <div className="mt-4">
        {byDate ? (
          <StackList slabs={[...shown].sort((a, b) => b.experiencedAt.getTime() - a.experiencedAt.getTime())} />
        ) : (
          <>
            {ranked.length > 0 && <StackList slabs={ranked} places={places} />}
            {unranked.length > 0 && (
              <section className="mt-8">
                <h2 className="title mb-3 text-2xl">Not rated yet</h2>
                <StackList slabs={unranked} />
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'true' : undefined}
      className={`flex min-h-11 shrink-0 items-center rounded-lg px-3 font-semibold ${active ? 'bg-ink text-ground' : 'text-mute'}`}
    >
      {children}
    </Link>
  );
}
