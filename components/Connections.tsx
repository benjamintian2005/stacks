import Link from 'next/link';
import { notFound } from 'next/navigation';
import PersonRow from '@/components/PersonRow';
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
  const name = profile.displayName || profile.username;

  return (
    <div className="page">
      <h1 className="font-bold">{list === 'followers' ? (isMe ? 'Your followers' : `Who follows ${name}`) : isMe ? 'Who you follow' : `Who ${name} follows`}</h1>
      <Link href={`${base}/${list === 'followers' ? 'following' : 'followers'}`} replace className="link">
        {list === 'followers' ? 'Following' : 'Followers'}
      </Link>
      <ul>
        {people.map((person) => (
          <PersonRow key={person.id} person={person} me={me} />
        ))}
      </ul>
      {people.length === 0 && (
        <>
          <p>{list === 'followers' ? (isMe ? 'Nobody follows you yet. Share your profile with a friend.' : 'Nobody follows them yet.') : isMe ? "You don't follow anyone yet." : "They don't follow anyone yet."}</p>
          {isMe && list === 'following' && (
            <Link href="/search" className="link">
              Find people
            </Link>
          )}
        </>
      )}
    </div>
  );
}
