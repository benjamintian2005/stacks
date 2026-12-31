import Link from 'next/link';
import { pieces } from '@/lib/mentions';
import { websiteLabel } from '@/lib/website';

/** What someone wrote, with links that work and mentions that lead to people. Goes inside a paragraph. */
export default function RichText({ text, mentions }: { text: string; /** Usernames that exist, in lower case. */ mentions: string[] }) {
  // Above the link that covers all of the paper, see Caption.
  const link = 'relative z-10 underline underline-offset-3';
  return pieces(text, mentions).map((piece, i) =>
    piece.mention ? (
      <Link key={i} href={`/u/${piece.mention}`} className={link}>
        {piece.text}
      </Link>
    ) : piece.href ? (
      <a key={i} href={piece.href} target="_blank" rel="noopener noreferrer nofollow ugc" className={link}>
        {websiteLabel(piece.href)}
      </a>
    ) : (
      piece.text
    ),
  );
}
