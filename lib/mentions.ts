/** "@sam" in a note, comment or bio. Usernames are letters, digits and underscores, and capitals don't matter. */
const MENTION = /(?<![\w@/.])@(\w{3,20})(?!\w)/g;
const LINK = /\bhttps?:\/\/[^\s<>"]+[^\s<>".,;:!?'’)\]]/g;

/** Everyone a text mentions, in lower case and once each. They may not exist. */
export function mentionedIn(text: string | null | undefined): string[] {
  return [...new Set([...(text ?? '').matchAll(MENTION)].map((match) => match[1].toLowerCase()))];
}

export type Piece = { text: string; mention?: string; href?: string };

/** Cuts a text into plain parts, links, and mentions of people in `real`. Joined together they are the text again. */
export function pieces(text: string, real: Iterable<string>): Piece[] {
  const people = new Set(real);
  const found = [
    ...[...text.matchAll(LINK)].map((match): Piece & { at: number } => ({ at: match.index, text: match[0], href: match[0] })),
    ...[...text.matchAll(MENTION)]
      .filter((match) => people.has(match[1].toLowerCase()))
      .map((match): Piece & { at: number } => ({ at: match.index, text: match[0], mention: match[1] })),
  ].sort((a, b) => a.at - b.at);

  const result: Piece[] = [];
  let end = 0;
  for (const { at, ...piece } of found) {
    // Inside a link, like medium.com/@sam.
    if (at < end) continue;
    if (at > end) result.push({ text: text.slice(end, at) });
    result.push(piece);
    end = at + piece.text.length;
  }
  if (end < text.length) result.push({ text: text.slice(end) });
  return result;
}

/** What is being typed right before the cursor, when that is a mention: "with @sa|" gives "sa". */
export const typingMention = (text: string, cursor: number) => text.slice(0, cursor).match(/(?:^|[^\w@/.])@(\w{1,20})$/)?.[1] ?? null;
