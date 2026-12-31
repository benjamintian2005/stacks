import Link from 'next/link';
import { notFound } from 'next/navigation';
import PersonRow from '@/components/PersonRow';
import Tabs from '@/components/Tabs';
import { requireUserId } from '@/lib/auth';
import { findProfile, followersOf, followingOf } from '@/lib/people';

/** Someone's followers, or the people they follow. */
export default async function Connections({ username, list }: { username: string; list: 'followers' | 'following' }) {
  const me = await requireUserId();
  const profile = await findProfile(username, me);
  if (!profile || profile.isBlocked) notFound();
  const people = await (list === 'followers' ? followersOf : followingOf)(profile.id, me);
  const base = `/u/${profile.username}`;
  const isMe = profile.id === me;

  return (
    <div className="mx-auto max-w-[40rem] sm:border-x sm:border-line">
      <h1 className="p-4 pb-1">
        <Link href={base} className="title inline-flex min-h-11 items-center text-3xl hover:underline">
          {profile.displayName || profile.username}
        </Link>
      </h1>
      <Tabs
        label="Connections"
        tabs={[
          { href: `${base}/followers`, label: 'Followers', active: list === 'followers' },
          { href: `${base}/following`, label: 'Following', active: list === 'following' },
        ]}
      />
      <ul className="px-4">
        {people.map((person) => (
          <PersonRow key={person.id} person={person} me={me} />
        ))}
      </ul>
      {people.length === 0 && (
        <div className="p-4">
          <p className="text-lg">
            {list === 'followers' ? (isMe ? 'Nobody follows you yet. Share your profile with a friend.' : 'Nobody follows them yet.') : isMe ? "You don't follow anyone yet." : "They don't follow anyone yet."}
          </p>
          {isMe && list === 'following' && (
            <Link href="/search" className="btn btn-quiet mt-4">
              Find people
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
