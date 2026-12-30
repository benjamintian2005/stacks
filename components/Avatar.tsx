import Image from 'next/image';

const COLORS = ['bg-sports', 'bg-music', 'bg-stage', 'bg-outdoors', 'bg-places', 'bg-food', 'bg-games', 'bg-books'];

/** A colour that is always the same for this person. `shift` gives another one, to go next to it. */
export const personColor = (username: string, shift = 0) =>
  COLORS[([...username].reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 9973, 7) + shift) % COLORS.length];

/** Someone's picture, or their initial on their colour. */
export default function Avatar({ person, size = 'h-11 w-11 text-xl' }: { person: { username: string; displayName: string | null; avatarUrl: string | null }; size?: string }) {
  if (person.avatarUrl) {
    return (
      <span className={`relative block shrink-0 overflow-hidden rounded-full bg-line ${size}`}>
        <Image src={person.avatarUrl} alt="" fill sizes="96px" className="object-cover" />
      </span>
    );
  }
  return (
    <span aria-hidden className={`title flex shrink-0 items-center justify-center rounded-full uppercase text-slab ${personColor(person.username)} ${size}`}>
      {(person.displayName || person.username)[0]}
    </span>
  );
}
