import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import ActionButton from '@/components/ActionButton';
import PersonLine from '@/components/PersonLine';
import { deleteReported, ignoreReports, setSuspended } from '@/lib/actions/safety';
import { requireProfile } from '@/lib/auth';
import { timeAgo } from '@/lib/dates';
import { KIND_LABEL, REASON_LABEL } from '@/lib/reasons';
import { openCases, suspendedPeople } from '@/lib/safety';

export const metadata: Metadata = { title: 'Reports' };

/** What people reported, for moderators only. */
export default async function ReportsPage() {
  const me = await requireProfile();
  if (!me.isModerator) notFound();
  const [cases, suspended] = await Promise.all([openCases(), suspendedPeople()]);

  return (
    <div className="page">
      <h1 className="font-bold">Reports</h1>
      {cases.length === 0 && <p >Nothing to look at.</p>}
      <ul>
        {cases.map(({ kind, targetId, person, quote, photos, isGone, reports }) => {
          const target = { kind, targetId };
          const thing = KIND_LABEL[kind];
          return (
            <li key={`${kind} ${targetId}`} className="border-b border-line py-5">
              <ul className="mb-3">
                {reports.map(({ id, reason, note, createdAt, reporter }) => (
                  <li key={id} className="[overflow-wrap:anywhere]">
                    {REASON_LABEL[reason]}
                    {note && <>: {note}</>}{' '}
                    <span className="text-mute">
                      @{reporter.username} · {timeAgo(createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="paper px-5 py-4">
                <p className="truncate text-mute">
                  <span>
                    {thing} {kind === 'PERSON' ? 'of' : 'by'} <span className="text-ink">@{person.username}</span>
                    {isGone && ', deleted since'}
                  </span>
                </p>
                <p className="mt-2 line-clamp-[12] whitespace-pre-wrap [overflow-wrap:anywhere]">{quote}</p>
                {photos.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-1">
                    {photos.map((url, i) => (
                      <span key={url} className="relative aspect-square overflow-hidden bg-film">
                        <Image src={url} alt={`Reported photo ${i + 1} of ${photos.length}`} fill sizes="200px" className="object-cover" />
                      </span>
                    ))}
                  </div>
                )}
                {kind !== 'COMMENT' && !isGone && (
                  <Link href={kind === 'POST' ? `/experience/${targetId}` : `/u/${person.username}`} className="link">
                    Open this {thing}
                  </Link>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-5.5">
                {kind !== 'PERSON' && !isGone && (
                  <ActionButton action={deleteReported.bind(null, target)} question={`Delete this ${thing} for good?`}>
                    Delete {thing}
                  </ActionButton>
                )}
                {person.id !== me.id && !person.suspendedAt && (
                  <ActionButton action={setSuspended.bind(null, person.id, true)} question={`Suspend @${person.username}? Nobody will see them or their posts, and they can't use Stacks. You can undo this.`}>
                    Suspend @{person.username}
                  </ActionButton>
                )}
                <ActionButton action={ignoreReports.bind(null, target)}>{isGone || person.suspendedAt ? 'Done' : 'Nothing wrong with it'}</ActionButton>
              </div>
            </li>
          );
        })}
      </ul>
      {suspended.length > 0 && (
        <section className="mt-8">
          <h2 className="font-bold">Suspended</h2>
          <ul>
            {suspended.map((person) => (
              <PersonLine key={person.id} person={person}>
                <ActionButton action={setSuspended.bind(null, person.id, false)}>Let back in</ActionButton>
              </PersonLine>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
