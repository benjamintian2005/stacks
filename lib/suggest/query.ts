import { isWholeYear, parseWhen, type When } from './when';

/** "I went to the ... with Dan last night": everything around the thing itself. */
const LEAD = new RegExp(
  '^(?:(?:so|just|finally|also|today|yesterday|last night)\\s+)*' +
    '(?:(?:i|we|me and \\w+|\\w+ and i|my (?:friends?|family|wife|husband|partner|dad|mom|brother|sister)(?: and i)?)\\s+)?' +
    '(?:(?:just|finally|also|recently)\\s+)*' +
    '(?:(?:(?:went|go|going|been|got|gone)\\s+(?:to\\s+)?(?:go\\s+)?(?:(?:see|watch|try|eat at|visit|explore|(?:hike|hiking|climb|climbing)(?: up| at| in| on)?)\\s+)?' +
    '|(?:see|saw|seen|seeing|watched|watching|attended|visited|visiting|did|tried|played|playing|read|reading|finished|beat|heard|(?:hiked|hiking|climbed|climbing)(?: up| at| in| on)?|explored|toured|binged|rewatched|reread)\\s+' +
    '|(?:listened to|ate at|ate|had|had dinner at|had lunch at|dinner at|lunch at|brunch at|breakfast at(?! tiffany)|drinks at|trip to)\\s+))?',
  'i',
);

export type Query = {
  /** What was typed, trimmed. */
  full: string;
  /** Without the lead-in, the date and "with Dan". */
  core: string;
  /** The part before "at" or "in", when there is one: who or what, without where. */
  subject: string;
  place: string | null;
  when: When | null;
};

export function parseQuery(text: string, today: string): Query {
  const full = text.trim().replace(/\s+/g, ' ');
  const when = parseWhen(full, today);

  let core = full;
  if (when && !isWholeYear(when)) {
    const at = core.toLowerCase().indexOf(when.phrase);
    core = `${core.slice(0, at)} ${core.slice(at + when.phrase.length)}`.replace(/\s+/g, ' ').trim();
  }
  core = core.replace(LEAD, '').replace(/\s+with (?:my |the )?[\w' ]+$/i, '').replace(/^(?:the|a|an|my)\s+(?=\S)/i, '').replace(/[\s,.!-]+$/, '').trim() || full;

  const split = core.match(/^(.+?)\s+(?:at|@|in)\s+(?:the\s+)?(.+)$/i);
  return { full, core, subject: split ? split[1] : core, place: split ? split[2] : null, when };
}
