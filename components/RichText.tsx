import Link from 'next/link';
import { pieces } from '@/lib/mentions';
import { websiteLabel } from '@/lib/website';

/** What someone wrote, with links that work and mentions that lead to people. Goes inside a paragraph. */
export default function RichText({ text, mentions }: { text: string; /** Usernames that exist, in lower case. */ mentions: string[] }) {
  // Above the link that covers a whole post, see Post.
  const link = 'relative z-10 font-bold underline decoration-line decoration-2 underline-offset-2 hover:decoration-ink';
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
