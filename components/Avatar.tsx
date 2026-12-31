import Image from 'next/image';

/** Someone's picture, as a small print. Without one, blank film, so that lists line up. */
export default function Avatar({ person, size = 'h-12 w-12' }: { person: { avatarUrl: string | null }; size?: string }) {
  return (
    <span aria-hidden className={`paper block shrink-0 p-[0.1875rem] ${size}`}>
      <span className="relative block h-full overflow-hidden bg-film">{person.avatarUrl && <Image src={person.avatarUrl} alt="" fill sizes="96px" className="object-cover" />}</span>
    </span>
  );
}
