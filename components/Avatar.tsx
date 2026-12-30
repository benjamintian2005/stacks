import Image from 'next/image';

const COLORS = ['bg-sports', 'bg-music', 'bg-stage', 'bg-outdoors', 'bg-places', 'bg-food', 'bg-games', 'bg-books'];

/** Someone's picture, or their initial on a colour that is always the same for them. */
export default function Avatar({ person, size = 'h-11 w-11 text-xl' }: { person: { username: string; displayName: string | null; avatarUrl: string | null }; size?: string }) {
  if (person.avatarUrl) {
    return (
      <span className={`relative block shrink-0 overflow-hidden rounded-full ${size}`}>
        <Image src={person.avatarUrl} alt="" fill sizes="80px" className="object-cover" />
      </span>
    );
  }
  const color = COLORS[[...person.username].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 9973, 7) % COLORS.length];
  return (
    <span aria-hidden className={`title flex shrink-0 items-center justify-center rounded-full uppercase text-slab ${color} ${size}`}>
      {(person.displayName || person.username)[0]}
    </span>
  );
}
